// Runs the steps of ONE job as separate ffmpeg processes, one at a time, behind a single RunningProcess (P08 segment export).
// Each process goes through runProcess, so each has its own wall-clock limit and 60 s watchdog on the suspend-aware timers:
// this file adds no timer. The first failing step ends the job with that step's outcome; a cancel stops the current process
// and starts no later one. Progress is merged: (weight of finished steps + weight x ratio of the current one) / total weight.
import { PROBE_TIMEOUT_MS, buildInputArgs, defaultJobTimeoutMs, validateFfmpegArgs } from '../ffmpeg/ffmpeg-spawn-policy';
import type { ProgressUpdate } from '../ffmpeg/progress-parser';
import { runProcess } from '../ffmpeg/run-process';
import type { RunProcessOptions, RunningProcess } from '../ffmpeg/run-process';
import { logCode } from './error-code';
import type { JobLogger, JobOutcome } from './job-errors';
import type { JobSpec, JobStep } from './job-types';

const FRAME_COUNT_ARGS = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0'];
/** Nothing exited non-zero: the file is simply not what the plan said. jobErrorFor turns it into FFMPEG_EXIT_NONZERO + reason `segment-frame-count`. */
const FRAME_COUNT_MISMATCH: JobOutcome = { kind: 'segment-frame-count' };

/** What the runner holds for a job with steps: like a RunningProcess, but `done` may also say a step's file had the wrong frame count. */
export interface RunningSteps {
  pid: number | undefined;
  cancel(): void;
  done: Promise<JobOutcome>;
}

export interface RunJobStepsOptions {
  binPath: string;
  /** ffprobe, for the steps that carry `verifyFrames`; such a step with no ffprobe path ends the job as a spawn error, never as a pass. */
  probePath?: string;
  /** Codes and numbers only: error code + step index of a process that could not be started; step + expected + actual frames of a segment that failed its check. */
  log?: JobLogger;
  steps: JobStep[];
  totalUs: number;
  watchdogMs: number;
  graceMs?: number;
  onUpdate(u: ProgressUpdate): void;
  /** Tests only. */
  run?: (o: RunProcessOptions) => RunningProcess;
}

/** What enqueue() checks: the spawn policy on `args`, or on every step when the job has steps (which then needs `args` empty and bin ffmpeg). */
export function validateJobArgs(spec: Pick<JobSpec, 'args' | 'steps' | 'bin'>): { ok: true } | { ok: false; reason: string } {
  if (!spec.steps) return validateFfmpegArgs(spec.args);
  if (spec.bin !== 'ffmpeg' || spec.args.length > 0 || spec.steps.length === 0) return { ok: false, reason: 'a job with steps needs bin ffmpeg, empty args and at least one step' };
  for (const s of spec.steps) {
    const verdict = validateFfmpegArgs(s.args);
    if (!verdict.ok) return verdict;
  }
  return { ok: true };
}

export function runJobSteps(o: RunJobStepsOptions): RunningSteps {
  const run = o.run ?? runProcess;
  const totalWeight = o.steps.reduce((sum, s) => sum + s.weight, 0);
  let cancelled = false;
  let current: RunningProcess | undefined;
  let finishedWeight = 0;
  let lastUs = 0;

  const report = (step: JobStep, ratio: number, speed: number | undefined, done: boolean): void => {
    const share = totalWeight > 0 ? (finishedWeight + step.weight * Math.min(1, Math.max(0, ratio))) / totalWeight : 0;
    lastUs = Math.max(lastUs, Math.round(share * o.totalUs)); // never backwards
    const timelineSpeed = speed !== undefined && totalWeight > 0 && step.durationUs > 0 ? speed * ((step.weight * o.totalUs) / (totalWeight * step.durationUs)) : undefined;
    o.onUpdate({ outTimeUs: lastUs, ...(timelineSpeed === undefined ? {} : { speed: timelineSpeed }), done });
  };

  /** Starts one process as the current one; null (and a code-only log line) when it cannot be started. */
  const launch = (stepIndex: number, make: () => RunProcessOptions): RunningProcess | null => {
    try {
      current = run(make());
      return current;
    } catch (err) {
      o.log?.error('job step could not be started', { code: logCode(err), step: stepIndex });
      return null;
    }
  };

  /** null = the segment file holds the planned number of frames (ffprobe reads the container's count, it decodes nothing). */
  async function verifyFrames(stepIndex: number, check: NonNullable<JobStep['verifyFrames']>): Promise<JobOutcome | null> {
    const probePath = o.probePath;
    if (probePath === undefined) return { kind: 'spawn-error', errno: 'ENOENT' };
    const probe = launch(stepIndex, () => ({ bin: 'ffprobe', binPath: probePath, args: [...buildInputArgs(check.path), ...FRAME_COUNT_ARGS], timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: 64 }));
    if (probe === null) return { kind: 'spawn-error', errno: undefined };
    const outcome = await probe.done;
    if (outcome.kind !== 'ok') return outcome;
    const counted = outcome.stdout.trim();
    const actual = /^\d+$/.test(counted) ? Number(counted) : undefined;
    if (actual === check.frames) return null;
    // Numbers only: which step, what was planned, what ffprobe counted (left out when it printed no integer). No path, no ffprobe text.
    o.log?.error('segment frame count differs from the plan', { step: stepIndex, expected: check.frames, ...(actual === undefined ? {} : { actual }) });
    return FRAME_COUNT_MISMATCH;
  }

  const sequence = async (): Promise<JobOutcome> => {
    for (const [i, step] of o.steps.entries()) {
      if (cancelled) return { kind: 'cancelled' };
      const running = launch(i, () => ({
        bin: 'ffmpeg',
        binPath: o.binPath,
        args: step.args,
        timeoutMs: step.timeoutMs ?? defaultJobTimeoutMs(step.durationUs),
        progress: { watchdogMs: o.watchdogMs, onUpdate: (u) => report(step, step.durationUs > 0 ? u.outTimeUs / step.durationUs : 0, u.speed, false) },
        collectStdoutBytes: 0,
        graceMs: o.graceMs,
      }));
      if (running === null) return { kind: 'spawn-error', errno: undefined };
      const outcome = await running.done;
      if (outcome.kind !== 'ok') return outcome;
      if (step.verifyFrames) {
        const verdict = await verifyFrames(i, step.verifyFrames);
        if (verdict !== null) return verdict;
      }
      report(step, 1, undefined, i === o.steps.length - 1);
      finishedWeight += step.weight;
    }
    return cancelled ? { kind: 'cancelled' } : { kind: 'ok', stdout: '' };
  };

  // The first process starts synchronously (the runner reads `pid` and may cancel right after this returns).
  const done = sequence();
  return {
    get pid(): number | undefined {
      return current?.pid;
    },
    cancel(): void {
      cancelled = true;
      current?.cancel();
    },
    done,
  };
}
