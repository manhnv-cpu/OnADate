// Runs ONE ffmpeg/ffprobe process to its end and reports how it ended. Owns the timers (S-04 wall-clock limit, 60 s
// no-progress watchdog), the SIGTERM -> grace -> SIGKILL escalation and the bounded stderr tail. No job/IPC knowledge.
import { StringDecoder } from 'node:string_decoder';
import { KILL_GRACE_MS, MAX_TIMER_MS, classifyFfmpegStderr } from './ffmpeg-spawn-policy';
import type { FfmpegFailureReason } from './ffmpeg-spawn-policy';
import { parseProgressChunk } from './progress-parser';
import type { ProgressUpdate } from './progress-parser';
import { spawnFfmpeg } from './spawn-ffmpeg';
import type { FfmpegChild } from './spawn-ffmpeg';
import { realClock, startLimitTimers } from './suspend-aware-timers';
import type { ClockHandle, SuspendClock } from './suspend-aware-timers';

export type ProcessOutcome =
  | { kind: 'ok'; stdout: string; bytes?: Buffer }
  | { kind: 'exit'; code: number; reason: FfmpegFailureReason; tail: string[] }
  | { kind: 'signal'; signal: string; tail: string[] }
  | { kind: 'timeout' | 'stalled' | 'cancelled' }
  | { kind: 'spawn-error'; errno: string | undefined };

export interface RunProcessOptions {
  bin: 'ffmpeg' | 'ffprobe';
  binPath: string;
  args: string[];
  timeoutMs: number;
  /** ffmpeg only: stdout is a `-progress pipe:1` stream; every update re-arms the watchdog. */
  progress?: { watchdogMs: number; onUpdate(u: ProgressUpdate): void };
  /** ffprobe: keep stdout (up to this many bytes) for the caller to parse. */
  collectStdoutBytes?: number;
  /** ffmpeg writing a binary result to `pipe:1` (a still frame): keep stdout as bytes; MORE than this many bytes cancels the process (outcome 'cancelled'). */
  collectStdoutBinaryBytes?: number;
  graceMs?: number;
  /** Tests only: the clock the limits run on. Default is the real one. */
  clock?: SuspendClock;
}
export interface RunningProcess {
  pid: number | undefined;
  cancel(): void;
  done: Promise<ProcessOutcome>;
}

const TAIL_KEEP = 50;
const MAX_LINE = 4096;

export function runProcess(o: RunProcessOptions): RunningProcess {
  // ffmpeg only reports progress when asked: key=value blocks on stdout every 0.5 s (API_CONTRACT job:progress).
  // `-v error`: at the default level ffmpeg prints the input's metadata (title, comment, GPS) to stderr and so into the log (audit S-02).
  const args = o.progress ? ['-v', 'error', '-progress', 'pipe:1', '-nostats', ...o.args] : o.args;
  const child: FfmpegChild = spawnFfmpeg(o.bin, o.binPath, args);
  const graceMs = o.graceMs ?? KILL_GRACE_MS;
  let cause: 'timeout' | 'stalled' | 'cancelled' | undefined;
  let ended = false;
  const clock = o.clock ?? realClock;
  let killTimer: ClockHandle | undefined;
  const lines: string[] = [];
  let partial = '';
  let carry = '';
  let collected = '';
  const binary: Buffer[] = [];
  let binaryLength = 0;
  const decoder = new StringDecoder('utf8');

  const stop = (why: 'timeout' | 'stalled' | 'cancelled'): void => {
    if (cause || ended) return;
    cause = why;
    child.kill('SIGTERM');
    killTimer = clock.setTimeout(() => child.kill('SIGKILL'), graceMs);
  };
  const limits = startLimitTimers({
    clock,
    wallClockMs: Math.min(o.timeoutMs, MAX_TIMER_MS),
    watchdogMs: o.progress?.watchdogMs,
    onWallClock: () => stop('timeout'),
    onStalled: () => stop('stalled'),
  });

  child.stdout?.on('data', (buf: Buffer) => {
    if (o.progress) {
      const parsed = parseProgressChunk(buf.toString('utf8'), carry);
      carry = parsed.carry;
      if (parsed.updates.length > 0) limits.armWatchdog();
      for (const u of parsed.updates) o.progress.onUpdate(u);
    } else if (o.collectStdoutBinaryBytes !== undefined) {
      binaryLength += buf.length;
      if (binaryLength > o.collectStdoutBinaryBytes) stop('cancelled'); // more than the caller sized for: stop the producer, keep nothing
      else binary.push(buf);
    } else if (o.collectStdoutBytes !== undefined && collected.length < o.collectStdoutBytes) {
      collected += buf.toString('utf8').slice(0, o.collectStdoutBytes - collected.length);
    }
  });
  child.stderr?.on('data', (buf: Buffer) => {
    const parts = (partial + decoder.write(buf)).split('\n');
    partial = (parts.pop() ?? '').slice(-MAX_LINE);
    for (const part of parts) lines.push(part.slice(0, MAX_LINE));
    if (lines.length > TAIL_KEEP * 2) lines.splice(0, lines.length - TAIL_KEEP);
  });

  const done = new Promise<ProcessOutcome>((resolve) => {
    const finish = (outcome: ProcessOutcome): void => {
      ended = true;
      limits.dispose();
      killTimer?.cancel();
      resolve(outcome);
    };
    child.once('error', (err: NodeJS.ErrnoException) => finish({ kind: 'spawn-error', errno: err.code }));
    child.once('close', (code, signal) => {
      if (partial) lines.push(partial);
      const tail = lines.slice(-TAIL_KEEP);
      if (cause) return finish({ kind: cause });
      if (signal) return finish({ kind: 'signal', signal, tail });
      if (code === 0) return finish({ kind: 'ok', stdout: collected, ...(o.collectStdoutBinaryBytes === undefined ? {} : { bytes: Buffer.concat(binary, binaryLength) }) });
      finish({ kind: 'exit', code: code ?? -1, reason: classifyFfmpegStderr(tail), tail });
    });
  });
  return { pid: child.pid, cancel: () => stop('cancelled'), done };
}
