// beto-cli `render`: the job runner's emit sink. The one watched job's progress becomes one JSON line per event on stdout; its end (done or
// failed) is kept as an outcome that `wait()` hands to runCliRender, which writes the last line. A terminal event that arrives before wait()
// is not lost. Error lines carry the error code and, only when it is a short token, `details.reason`: never message text, details or ffmpeg output (S-01 rule 3).
import type { AppError, IpcEvents, JobId } from '@shared/ipc-contract';
import type { JobRunnerDeps } from '../jobs/job-runner';
import { writeJsonLine } from './cli-output';

export type CliJobOutcome = { done: true; outputPath?: string } | { done: false; error: AppError };
export interface CliErrorLine {
  type: 'error';
  code: string;
  reason?: string;
}

type JobEvent = 'job:progress' | 'job:done' | 'job:failed';
const REASON_TOKEN = /^[A-Za-z0-9._-]{1,64}$/; // `preset-aspect`, `missing`, `segment-frame-count`; free text (it may quote a path) is dropped

export function cliErrorLine(error: Pick<AppError, 'code' | 'details'>): CliErrorLine {
  const reason = error.details?.reason;
  const line: CliErrorLine = { type: 'error', code: error.code };
  if (typeof reason === 'string' && REASON_TOKEN.test(reason)) line.reason = reason;
  return line;
}

export interface CliJobEvents {
  /** Pass as `emit` of createJobRunner. */
  emit: JobRunnerDeps['emit'];
  /** Progress lines are printed for this job only. */
  watch(jobId: JobId): void;
  wait(jobId: JobId): Promise<CliJobOutcome>;
}

export function createCliJobEvents(out: NodeJS.WritableStream): CliJobEvents {
  let watched: JobId | null = null;
  const outcomes = new Map<JobId, CliJobOutcome>();
  const waiters = new Map<JobId, (o: CliJobOutcome) => void>();
  const settle = (jobId: JobId, outcome: CliJobOutcome): void => {
    outcomes.set(jobId, outcome);
    waiters.get(jobId)?.(outcome);
    waiters.delete(jobId);
  };
  const handlers: { [E in JobEvent]: (p: IpcEvents[E]) => void } = {
    'job:progress': (p) => {
      if (p.jobId !== watched) return;
      writeJsonLine(out, { type: 'progress', ratio: p.ratio, outTimeUs: p.outTimeUs, ...(p.speed === undefined ? {} : { speed: p.speed }), ...(p.etaSec === undefined ? {} : { etaSec: p.etaSec }) });
    },
    'job:done': (p) => settle(p.jobId, p.result.outputPath === undefined ? { done: true } : { done: true, outputPath: p.result.outputPath }),
    'job:failed': (p) => settle(p.jobId, { done: false, error: p.error }),
  };
  return {
    emit<E extends JobEvent>(event: E, payload: IpcEvents[E]): void {
      const handler: (p: IpcEvents[E]) => void = handlers[event];
      handler(payload);
    },
    watch: (jobId) => void (watched = jobId),
    wait: (jobId) => {
      const known = outcomes.get(jobId);
      if (known) return Promise.resolve(known);
      return new Promise((resolve) => void waiters.set(jobId, resolve));
    },
  };
}
