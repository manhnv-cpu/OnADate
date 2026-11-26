// THE place where BETO starts ffmpeg/ffprobe (test_spawnPolicy_child_process_is_imported_only_by_spawn_ffmpeg keeps it so).
// argv array, shell:false, minimal environment, no stdin, `-nostdin` for ffmpeg, args checked by the spawn policy first.
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { validateFfmpegArgs } from './ffmpeg-spawn-policy';

/** Nothing from the user's environment (DYLD_*, proxies, tokens) reaches the media decoder. */
const MINIMAL_ENV: Record<string, string> = { PATH: '/usr/bin:/bin', LC_ALL: 'C' };

let spawned = 0;
const live = new Map<number, ChildProcess>();

export type FfmpegChild = ChildProcess;

export function spawnCount(): number {
  return spawned;
}
/** Pids of processes started here that have not exited yet (test hook 'jobPids'). */
export function livePids(): number[] {
  return [...live.keys()];
}

/** Throws (programming error) when the args break the spawn policy; otherwise returns the running child. `binPath` comes from resolveFfmpegPaths. */
export function spawnFfmpeg(bin: 'ffmpeg' | 'ffprobe', binPath: string, args: string[]): ChildProcess {
  const verdict = validateFfmpegArgs(args);
  if (!verdict.ok) throw new Error(`ffmpeg args rejected by spawn policy: ${verdict.reason}`);
  const argv = bin === 'ffmpeg' ? ['-nostdin', '-hide_banner', ...args] : ['-hide_banner', ...args];
  const child = spawn(binPath, argv, { shell: false, stdio: ['ignore', 'pipe', 'pipe'], env: MINIMAL_ENV, windowsHide: true });
  spawned += 1;
  if (child.pid !== undefined) {
    const pid = child.pid;
    live.set(pid, child);
    child.once('close', () => void live.delete(pid));
    child.once('error', () => void live.delete(pid));
  }
  return child;
}
