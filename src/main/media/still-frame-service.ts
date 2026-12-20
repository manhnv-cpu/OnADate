// media:stillFrame (phase 09a, T-011 option A2): one RGBA frame of the ORIGINAL media for the paused/captured preview. The path comes
// only from the path guard (never from the renderer), the graph is built from numbers and validated like an export graph, argv goes
// through the spawn policy, and ffmpeg's stderr never leaves the main log (S-01). At most ONE ffmpeg runs: a new request cancels the one
// before it (the user moved on) and waits for it to end, and will-quit cancels it too (installCancelOnQuit in media-ipc.ts).
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { buildStillFramePass, STILL_MAX_PIXELS } from '@shared/export-compiler/still-frame-pass';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { fail, ok } from '@shared/app-error';
import type { AppError, IpcChannels, Result } from '@shared/ipc-contract';
import { inputArgs } from '../export/export-job-spec';
import { redactFfmpegStderrTail } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import type { ProcessOutcome, RunningProcess } from '../ffmpeg/run-process';
import { logCode } from '../jobs/error-code';
import { appError } from '../jobs/job-errors';
import { log as mainLog } from '../logging/logger';
import { resolveAllowed } from '../security/path-guard';
import { checkAssetFile } from './image-file-check';

export type StillFrameRequest = IpcChannels['media:stillFrame']['req'];
export type StillFrameResponse = IpcChannels['media:stillFrame']['res'];
type Logger = Record<'warn' | 'error', (msg: string, meta?: Record<string, unknown>) => void>;

/** A 4K HEVC seek is well under 2 s (spike E3); past this it is a hang, not a slow decode. */
export const STILL_TIMEOUT_MS = 20_000;

export interface StillFrameServiceDeps {
  /** Path of the ffmpeg binary; may throw when it cannot be found (FFMPEG_NOT_FOUND). */
  binPath(): string;
  log?: Logger;
  timeoutMs?: number;
}

interface Run {
  proc: RunningProcess;
  /** Who stopped it: a newer request or quit. null = nobody, so a 'cancelled' outcome came from the byte cap (more output than a frame). */
  stoppedBy: 'newer' | 'quit' | null;
}

const failure = (error: AppError): Result<never> => ({ ok: false, error });
const refuse = (reason: string): Result<never> => fail('VALIDATION_ERROR', 'The still frame request is not valid', { reason });
const notAvailable = (reason: string): Result<never> => fail('MEDIA_NOT_FOUND', 'A media file of the project is not available', { reason });
/** What ties a log line to a request when someone reports a missing frame: an opaque id and a time, never a path. */
const whoIs = (r: StillFrameRequest): { assetId: string; sourceUs: number } => ({ assetId: r.asset.id, sourceUs: r.sourceUs });
const superseded = (): Result<never> => failure(appError('JOB_CANCELLED', 'The still frame request was replaced'));

export function createStillFrameService(d: StillFrameServiceDeps) {
  const log = d.log ?? mainLog;
  let current: Run | null = null;
  let spawned = 0;
  let ticket = 0; // a request that finds a newer number after an await gives up: it was replaced before its ffmpeg started
  let closed = false; // set by cancelAll (will-quit, the quit is certain): nothing spawns after it, so nothing outlives the app (audit S-02)

  function check(r: StillFrameRequest): Result<never> | null {
    const even = (n: number): boolean => Number.isInteger(n) && n >= 2 && n % 2 === 0;
    if (!even(r.width) || !even(r.height) || r.width * r.height > STILL_MAX_PIXELS) return refuse('size');
    if (r.asset.kind === 'audio') return refuse('not-video'); // video or image (T-111); an image's 60 min source makes any time below valid
    if (!Number.isInteger(r.sourceUs) || r.sourceUs < 0 || r.sourceUs >= r.asset.probe.durationUs) return refuse('source-time');
    return null;
  }

  function resultOf(o: ProcessOutcome, run: Run, r: StillFrameRequest): Result<StillFrameResponse> {
    const who = whoIs(r);
    switch (o.kind) {
      case 'ok': {
        if (!o.bytes || o.bytes.length !== r.width * r.height * 4) return failure(appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', 'short-output'));
        const b = o.bytes;
        const whole = b.byteOffset === 0 && b.buffer.byteLength === b.length; // a pooled slice would drag its whole pool across IPC
        return ok({ width: r.width, height: r.height, rgba: whole ? new Uint8Array(b.buffer) : new Uint8Array(b) });
      }
      case 'cancelled':
        return run.stoppedBy === null ? failure(appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', 'long-output')) : superseded();
      case 'timeout':
      case 'stalled':
        log.warn('still frame took too long', { kind: o.kind, ...who });
        return failure(appError('JOB_STALLED', 'The still frame took too long and was stopped', 'timeout'));
      case 'signal':
        log.error('ffmpeg was terminated by a signal (still frame)', { signal: o.signal, ...who, stderrTail: redactFfmpegStderrTail(o.tail) });
        return failure(appError('FFMPEG_CRASHED', 'ffmpeg stopped unexpectedly', 'unknown'));
      case 'exit':
        log.error('ffmpeg exited with a non-zero code (still frame)', { exitCode: o.code, reason: o.reason, ...who, stderrTail: redactFfmpegStderrTail(o.tail) });
        return failure(appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', o.reason));
      case 'spawn-error':
        log.error('ffmpeg could not be started (still frame)', { errno: o.errno, ...who });
        return failure(o.errno === 'ENOENT' || o.errno === 'EACCES' ? appError('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable') : appError('FFMPEG_CRASHED', 'ffmpeg could not be started', 'unknown'));
    }
  }

  async function stop(run: Run | null, by: 'newer' | 'quit'): Promise<void> {
    if (!run) return;
    run.stoppedBy ??= by;
    run.proc.cancel();
    await run.proc.done;
  }

  async function render(r: StillFrameRequest): Promise<Result<StillFrameResponse>> {
    if (closed) return superseded();
    const invalid = check(r);
    if (invalid) return invalid;
    const path = resolveAllowed(r.asset.originalPath, 'read');
    if (path === null) return notAvailable('not-granted');
    const mine = ++ticket;
    await stop(current, 'newer'); // one ffmpeg at a time: the previous one is gone before this one starts
    try {
      await access(path, constants.R_OK);
    } catch (err) {
      return notAvailable((err as NodeJS.ErrnoException).code === 'EACCES' ? 'unreadable' : 'missing');
    }
    const checked = await checkAssetFile(r.asset.kind, path); // audit T-111 S-01: the kind comes from the renderer; picture header + size
    if (mine !== ticket) return superseded();
    if (!checked.ok) return checked;

    const source = r.asset.kind === 'image' ? 'image' : 'video';
    const pass = buildStillFramePass({ path, sourceUs: r.sourceUs, fps: r.fps, width: r.width, height: r.height, source });
    const verdict = validateFilterScript(pass.filterGraph);
    if (!verdict.ok) return verdict;
    let run: Run;
    try {
      // `-v error`: at the default level ffmpeg prints the input's metadata (title, GPS) to stderr (audit S-02)
      const proc = runProcess({ bin: 'ffmpeg', binPath: d.binPath(), args: ['-v', 'error', ...pass.inputs.flatMap(inputArgs), '-filter_complex', pass.filterGraph, ...pass.outputArgs], timeoutMs: d.timeoutMs ?? STILL_TIMEOUT_MS, collectStdoutBinaryBytes: r.width * r.height * 4 });
      run = { proc, stoppedBy: null };
    } catch (err) {
      log.error('still frame could not be started', { code: logCode(err), ...whoIs(r) });
      return fail('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable');
    }
    spawned += 1;
    current = run;
    try {
      return resultOf(await run.proc.done, run, r);
    } finally {
      if (current === run) current = null;
    }
  }

  return {
    render,
    /** will-quit: SIGTERM goes out synchronously; requests still waiting give up. */
    async cancelAll(): Promise<void> {
      closed = true;
      ticket += 1;
      await stop(current, 'quit');
    },
    runs: (): number => spawned,
  };
}
