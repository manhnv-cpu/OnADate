// Process helpers for the fixture generator: locate the LGPL build and run ffmpeg/ffprobe without a shell.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** vendor/ffmpeg (or BETO_FFMPEG_DIR, a prefix holding bin/ or the bin dir itself). */
export function resolveBinaries(env = process.env) {
  const dir = env.BETO_FFMPEG_DIR ? path.resolve(env.BETO_FFMPEG_DIR) : path.join(REPO_ROOT, 'vendor', 'ffmpeg');
  const bin = existsSync(path.join(dir, 'bin', 'ffmpeg')) ? path.join(dir, 'bin') : dir;
  const ffmpeg = path.join(bin, 'ffmpeg');
  const ffprobe = path.join(bin, 'ffprobe');
  if (!existsSync(ffmpeg) || !existsSync(ffprobe)) {
    throw new Error(`ffmpeg/ffprobe not found in ${bin}. Run: bash scripts/ffmpeg/build-ffmpeg-lgpl.sh (or set BETO_FFMPEG_DIR)`);
  }
  return { ffmpeg, ffprobe };
}

// Resolves on 'drain' or 'close' and removes both listeners (once() in a race would leak one per call).
const drained = (stream) => new Promise((resolve) => {
  const done = () => { stream.off('drain', done); stream.off('close', done); resolve(); };
  stream.once('drain', done);
  stream.once('close', done);
});

/** Writes `count` frames with backpressure. Rejects when make() throws; a child that died early is reported by run(). */
async function pumpFrames(stdin, count, make) {
  stdin.on('error', () => {}); // EPIPE if the child exits early; its exit code reports the real failure
  for (let n = 0; n < count; n += 1) {
    const frame = make(n); // may throw: propagates to run(), which kills the child and rejects
    if (stdin.destroyed) return;
    if (!stdin.write(frame)) await drained(stdin);
  }
  stdin.end();
}

export const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Runs `bin args`. Options: frames {count, make(n) -> Buffer} piped to stdin; onStdout(chunk) streams binary stdout
 * instead of collecting text; fullStderr keeps all of stderr (default: last 4000 chars); timeoutMs (default 30 min)
 * kills the child. Resolves {stdout, stderr}; rejects with the stderr tail on a non-zero exit, with the make() error
 * if frame production fails, or on timeout.
 */
export function run(bin, args, { frames, onStdout, fullStderr = false, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: [frames ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const fail = (err) => { child.kill('SIGKILL'); settle(reject, err); };
    const timer = setTimeout(() => fail(new Error(`${path.basename(bin)} timed out after ${timeoutMs} ms`)), timeoutMs);
    child.stdout.on('data', (chunk) => {
      if (onStdout) onStdout(chunk);
      else stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      if (!fullStderr) stderr = stderr.slice(-4000);
    });
    child.on('error', (err) => settle(reject, err));
    child.on('close', (code) => {
      if (code === 0) settle(resolve, { stdout, stderr });
      else settle(reject, new Error(`${path.basename(bin)} exited ${code}: ${stderr.trim().slice(-4000)}`));
    });
    if (frames) pumpFrames(child.stdin, frames.count, frames.make).catch(fail);
  });
}
