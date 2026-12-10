// Perf-only helper: builds the AC-008 source clip (4K HEVC, VFR, ~60 s) out of the owner's real phone clips in BETO_REAL_MEDIA_DIR.
// The real clips are 4K H.264 VFR, 4-14 s each; they are concatenated (VFR timestamps kept, `-fps_mode passthrough`) and re-encoded
// to HEVC with the VideoToolbox encoder, which is what an iPhone 4K HEVC clip is. The result lives in the OS temp dir (never in the
// repo) and is reused by later runs while the source clips are unchanged. The real clips are only ever read.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { REPO_ROOT } from '../../e2e/support/launch-app';

/** 4K portrait clips of the owner's phone, played in this order and looped until 60 s are reached. */
const SOURCE_CLIPS = ['IMG_7067.MOV', 'IMG_7068.MOV', 'IMG_7070.MOV', 'IMG_7069.MOV', 'IMG_7067.MOV', 'IMG_7068.MOV'];
const TARGET_SECONDS = 60;

export interface RealMediaSource {
  path: string;
  seconds: number;
  /** Seconds spent preparing the clip (0 when reused); NOT part of any measured time. */
  buildSeconds: number;
}

/** The directory with the real clips, or undefined when the perf run has none (the media perf spec then skips). */
export const realMediaDir = (): string | undefined => {
  const dir = process.env.BETO_REAL_MEDIA_DIR;
  return dir && existsSync(dir) ? dir : undefined;
};

export function buildHevcVfrSource(dir: string): RealMediaSource {
  const clips = SOURCE_CLIPS.map((name) => join(dir, name));
  const identity = clips.map((p) => `${p}:${statSync(p).size}:${statSync(p).mtimeMs}`).join('|');
  const cacheDir = join(tmpdir(), 'beto-perf-media');
  mkdirSync(cacheDir, { recursive: true });
  const out = join(cacheDir, `hevc-vfr-4k-60s-${createHash('sha256').update(identity).digest('hex').slice(0, 12)}.mov`);
  if (existsSync(out)) return { path: out, seconds: TARGET_SECONDS, buildSeconds: 0 };
  const list = join(cacheDir, `concat-${process.pid}.txt`);
  writeFileSync(list, clips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const part = `${out}.part.mov`;
  const t0 = Date.now();
  execFileSync(
    resolve(REPO_ROOT, 'vendor/ffmpeg/bin/ffmpeg'),
    ['-hide_banner', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-map', '0:v:0', '-map', '0:a:0', '-t', String(TARGET_SECONDS),
      '-c:v', 'hevc_videotoolbox', '-tag:v', 'hvc1', '-q:v', '60', '-fps_mode', 'passthrough', '-c:a', 'aac', '-movflags', '+faststart', part],
    { timeout: 300_000, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  renameSync(part, out);
  return { path: out, seconds: TARGET_SECONDS, buildSeconds: (Date.now() - t0) / 1000 };
}
