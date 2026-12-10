// Counts the fake-ffmpeg processes still alive for one test (the shim carries a unique `--tag=<id>` in its argv).
import { execFileSync } from 'node:child_process';

export function livePids(tag: string): number[] {
  const out = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return out
    .split('\n')
    .filter((line) => line.includes(`--tag=${tag}`) && line.includes('fake-ffmpeg.mjs'))
    .map((line) => Number(line.trim().split(/\s+/)[0]));
}

/** Kills what a failing test left behind (only processes carrying this test's own tag). */
export function killLeftovers(tag: string): void {
  for (const pid of livePids(tag)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}
