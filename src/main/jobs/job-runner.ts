// Runs ffmpeg jobs: queue (<= 2 derived at a time, export never waits), progress events, cancel, watchdog, wall-clock
// timeout, `.part` cleanup. Errors reaching the renderer carry a code, a fixed message and `details.reason` only: the raw
// stderr stays in main and only a redacted 20-line tail is logged (S-01 rule 3).
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { fail, ok } from '@shared/app-error';
import { errorCode } from './error-code';
import { JobQueueFullError, JobRunnerClosedError, jobErrorFor } from './job-errors';
import type { JobOutcome } from './job-errors';
import type { IpcEvents, JobId, Result } from '@shared/ipc-contract';
import { finalizeSuccess } from './job-finalize';
import type { JobRunner, JobSpec } from './job-types';
import { defaultJobTimeoutMs, STALL_WATCHDOG_MS } from '../ffmpeg/ffmpeg-spawn-policy';
import type { FfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { runProcess } from '../ffmpeg/run-process';
import type { RunningProcess } from '../ffmpeg/run-process';
import type { JobLogger } from './job-errors';
import { runJobSteps, validateJobArgs } from './run-job-steps';
import type { RunningSteps } from './run-job-steps';

export type { JobRunner, JobSpec } from './job-types';
type JobEvent = 'job:progress' | 'job:done' | 'job:failed';
export interface JobRunnerDeps {
  resolvePaths(): Result<FfmpegPaths>;
  emit<E extends JobEvent>(event: E, payload: IpcEvents[E]): void;
  log: JobLogger;
  maxDerivedConcurrent?: number;
  /** Jobs allowed to wait for a slot (export excluded). Default 500. */
  maxQueued?: number;
  /** Asked when a job with `needsFreeBytes` starts; false => the job fails with DISK_FULL and nothing is spawned. */
  hasRoomFor?(bytes: number): Promise<boolean>;
  watchdogMs?: number;
  graceMs?: number;
}

interface Job {
  id: JobId;
  spec: JobSpec;
  ratio: number;
  running?: RunningSteps | RunningProcess;
  cancelled: boolean;
  settled: Promise<void>;
  settle(): void;
}

export function createJobRunner(deps: JobRunnerDeps): JobRunner {
  const maxDerived = deps.maxDerivedConcurrent ?? 2;
  const maxQueued = deps.maxQueued ?? 500;
  let closing = false; // set by cancelAll(): the app is quitting
  const queue: Job[] = [];
  const running = new Map<JobId, Job>();
  const all = new Map<JobId, Job>();

  const send = <E extends JobEvent>(event: E, payload: IpcEvents[E]): void => {
    try {
      deps.emit(event, payload);
    } catch (err) {
      deps.log.warn('job event delivery failed', { event, code: errorCode(err) });
    }
  };
  const base = (j: Job) => ({ jobId: j.id, kind: j.spec.kind, ...(j.spec.assetId ? { assetId: j.spec.assetId } : {}) });
  const derivedRunning = (): number => [...running.values()].filter((j) => j.spec.kind !== 'export').length;

  async function cleanup(j: Job, withPart: boolean): Promise<void> {
    const paths = [...(j.spec.tempPaths ?? []), ...(withPart && j.spec.partPath ? [j.spec.partPath] : [])];
    await Promise.all(paths.map((p) => rm(p, { force: true }).catch((err: unknown) => deps.log.warn('could not delete job file', { code: errorCode(err) }))));
  }

  async function finish(j: Job, outcome: JobOutcome): Promise<void> {
    let error = jobErrorFor(j.spec.kind, outcome, deps.log);
    let outputPath = j.spec.outputPath;
    if (!error) ({ error, outputPath } = await finalizeSuccess(j.spec, deps.log));
    await cleanup(j, error !== null);
    running.delete(j.id);
    all.delete(j.id);
    if (error) send('job:failed', { ...base(j), error });
    else send('job:done', { ...base(j), result: outputPath ? { outputPath } : {} });
    try {
      j.spec.onSettled?.();
    } catch (err) {
      deps.log.warn('job onSettled failed', { code: errorCode(err) });
    }
    j.settle();
    pump();
  }

  /** Takes the slot; a job with `needsFreeBytes` first asks again whether the disk has room (the enqueue-time answer is a snapshot). */
  function start(j: Job): void {
    running.set(j.id, j);
    const need = j.spec.needsFreeBytes;
    if (need === undefined || !deps.hasRoomFor) return spawnJob(j);
    void deps
      .hasRoomFor(need)
      .catch(() => true) // an unanswerable check must not stop the work
      .then((room) => (j.cancelled ? finish(j, { kind: 'cancelled' }) : room ? spawnJob(j) : finish(j, { kind: 'no-room' })));
  }

  function spawnJob(j: Job): void {
    const paths = deps.resolvePaths();
    if (!paths.ok) return void finish(j, { kind: 'spawn-error', errno: 'ENOENT' });
    try {
      const timeoutMs = j.spec.timeoutMs ?? defaultJobTimeoutMs(j.spec.durationUs);
      const progress =
        j.spec.bin === 'ffmpeg'
          ? {
              watchdogMs: deps.watchdogMs ?? STALL_WATCHDOG_MS,
              onUpdate: (u: { outTimeUs: number; speed?: number }): void => {
                j.ratio = j.spec.durationUs > 0 ? Math.min(1, u.outTimeUs / j.spec.durationUs) : 0;
                const etaSec = u.speed && u.speed > 0 && j.spec.durationUs > 0 ? Math.max(0, (j.spec.durationUs - u.outTimeUs) / 1e6 / u.speed) : undefined;
                send('job:progress', { ...base(j), ratio: j.ratio, outTimeUs: u.outTimeUs, ...(u.speed === undefined ? {} : { speed: u.speed }), ...(etaSec === undefined ? {} : { etaSec }) });
              },
            }
          : undefined;
      // A job with steps runs one process per step (each with its own limits); `timeoutMs` above is for single-process jobs only.
      j.running =
        j.spec.steps && progress
          ? runJobSteps({ binPath: paths.data.ffmpeg, probePath: paths.data.ffprobe, log: deps.log, steps: j.spec.steps, totalUs: j.spec.durationUs, watchdogMs: progress.watchdogMs, graceMs: deps.graceMs, onUpdate: progress.onUpdate })
          : runProcess({ bin: j.spec.bin, binPath: paths.data[j.spec.bin], args: j.spec.args, timeoutMs, progress, collectStdoutBytes: 0, graceMs: deps.graceMs });
    } catch (err) {
      deps.log.error('job could not be started', { kind: j.spec.kind, code: errorCode(err) });
      return void finish(j, { kind: 'spawn-error', errno: undefined });
    }
    if (j.cancelled) j.running.cancel();
    void j.running.done.then((o) => finish(j, o));
  }

  // export first; follow-ups of a finished proxy (thumbnails, waveform) before queued proxies (AC-010); FIFO inside a class
  const rank = (j: Job): number => (j.spec.kind === 'export' ? 0 : j.spec.kind === 'proxy' ? 2 : 1);

  function pump(): void {
    for (let i = 0; i < queue.length; ) {
      const j = queue[i];
      if (!j) break;
      if (j.spec.kind !== 'export' && derivedRunning() >= maxDerived) {
        i += 1;
        continue;
      }
      queue.splice(i, 1);
      start(j);
    }
  }

  const cancel = (id: JobId): Result<Record<string, never>> => {
    const job = all.get(id);
    if (!job) return fail('JOB_NOT_FOUND', 'No such job');
    job.cancelled = true;
    const at = queue.indexOf(job);
    if (at >= 0) {
      queue.splice(at, 1);
      void finish(job, { kind: 'cancelled' });
    } else job.running?.cancel();
    return ok({});
  };

  return {
    enqueue(spec) {
      const verdict = validateJobArgs(spec);
      if (!verdict.ok) throw new Error(`ffmpeg args rejected by spawn policy: ${verdict.reason}`);
      if (closing) throw new JobRunnerClosedError();
      if (spec.kind !== 'export' && queue.length >= maxQueued) throw new JobQueueFullError();
      let settle = (): void => undefined;
      const settled = new Promise<void>((resolve) => void (settle = resolve));
      const job: Job = { id: randomUUID(), spec, ratio: 0, cancelled: false, settled, settle };
      all.set(job.id, job);
      queue.push(job);
      queue.sort((a, b) => rank(a) - rank(b)); // Array.prototype.sort is stable
      pump();
      return job.id;
    },
    cancel,
    list: () => [...all.values()].map((j) => ({ jobId: j.id, kind: j.spec.kind, ...(j.spec.assetId ? { assetId: j.spec.assetId } : {}), ratio: j.ratio })),
    async cancelAll() {
      closing = true; // a job already inside onSuccess must not queue its follow-ups after the snapshot below
      const jobs = [...all.values()];
      for (const j of jobs) cancel(j.id);
      await Promise.all(jobs.map((j) => j.settled));
    },
  };
}

let instance: JobRunner | null = null;
/** Called once at startup (jobs-ipc.ts). */
export function configureJobRunner(deps: JobRunnerDeps): JobRunner {
  instance = createJobRunner(deps);
  return instance;
}
export function getJobRunner(): JobRunner {
  if (!instance) throw new Error('job runner is not configured');
  return instance;
}
