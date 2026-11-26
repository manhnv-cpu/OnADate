// What the renderer is told when a job ends badly, and what main logs about it. The renderer gets a code, a fixed message and
// details.reason only; the redacted 20-line stderr tail goes to the main log (S-01 rule 3).
import { fail } from '@shared/app-error';
import type { AppError, ErrorCode, JobKind } from '@shared/ipc-contract';
import { redactFfmpegStderrTail } from '../ffmpeg/ffmpeg-spawn-policy';
import type { ProcessOutcome } from '../ffmpeg/run-process';

export type JobLogger = Record<'info' | 'warn' | 'error', (msg: string, meta?: Record<string, unknown>) => void>;

/** enqueue() refuses a job when too many are already waiting (audit S-06). */
export class JobQueueFullError extends Error {
  constructor() {
    super('job queue is full');
    this.name = 'JobQueueFullError';
  }
}

/** Thrown by a job's onSuccess when it ends the job with a typed error of its own (export: EXPORT_OUTPUT_EXISTS `is-input`); finalizeSuccess hands `appError` to the renderer unchanged. */
export class JobResultError extends Error {
  constructor(readonly appError: AppError) {
    super('job result refused');
    this.name = 'JobResultError';
  }
}

export const appError = (code: ErrorCode, message: string, reason?: string): AppError => {
  const r = fail(code, message, reason ? { reason } : undefined);
  if (r.ok) throw new Error('unreachable');
  return r.error;
};

/** enqueue() refuses jobs once cancelAll() has run: the app is quitting, a late follow-up must not start a new ffmpeg. */
export class JobRunnerClosedError extends Error {
  constructor() {
    super('job runner is shutting down');
    this.name = 'JobRunnerClosedError';
  }
}

/** How a job ended: the process outcome, "refused at start because the disk has no room", or "a step finished but its file holds another number of frames than planned" (P08 review M-2). */
export type JobOutcome = ProcessOutcome | { kind: 'no-room' } | { kind: 'segment-frame-count' };

/** null = the process succeeded. */
export function jobErrorFor(kind: JobKind, o: JobOutcome, log: JobLogger): AppError | null {
  switch (o.kind) {
    case 'no-room':
      log.warn('job not started: not enough free disk space', { kind });
      return appError('DISK_FULL', 'There is not enough free disk space for this job');
    case 'segment-frame-count':
      log.error('export segment does not hold the planned number of frames', { kind });
      return appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', 'segment-frame-count');
    case 'ok':
      return null;
    case 'cancelled':
      return appError('JOB_CANCELLED', 'The job was cancelled');
    case 'timeout':
      log.warn('job exceeded its time limit', { kind });
      return appError('JOB_STALLED', 'The job took too long and was stopped', 'timeout');
    case 'stalled':
      log.warn('job made no progress', { kind });
      return appError('JOB_STALLED', 'The job stopped making progress', 'unknown');
    case 'signal':
      log.error('ffmpeg was terminated by a signal', { kind, signal: o.signal, stderrTail: redactFfmpegStderrTail(o.tail) });
      return appError('FFMPEG_CRASHED', 'ffmpeg stopped unexpectedly', 'unknown');
    case 'exit':
      log.error('ffmpeg exited with a non-zero code', { kind, exitCode: o.code, reason: o.reason, stderrTail: redactFfmpegStderrTail(o.tail) });
      return appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', o.reason);
    case 'spawn-error':
      log.error('ffmpeg could not be started', { kind, errno: o.errno });
      return o.errno === 'ENOENT' || o.errno === 'EACCES' ? appError('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable') : appError('FFMPEG_CRASHED', 'ffmpeg could not be started', 'unknown');
  }
}
