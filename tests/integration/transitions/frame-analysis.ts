// P12: reads exported video back as raw yuv420p frames (vendored ffmpeg, stdout) and measures small patches of them. Lives in
// tests/integration because it spawns a process (node:child_process is not in the web tsconfig).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { VENDOR_BIN } from '../media/media-harness';

export const FFMPEG = join(VENDOR_BIN, 'ffmpeg');

/** Bytes of one yuv420p frame (even sizes only). */
export const yuv420pFrameBytes = (width: number, height: number): number => width * height + 2 * (width / 2) * (height / 2);

/** Every video frame of `file`, decoded to yuv420p at its own size `width`×`height`, in display order. */
export function decodeYuvFrames(file: string, width: number, height: number): Buffer[] {
  const raw = execFileSync(FFMPEG, ['-v', 'error', '-nostdin', '-i', file, '-an', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], { maxBuffer: 2 ** 31 });
  const size = yuv420pFrameBytes(width, height);
  if (raw.length % size !== 0) throw new Error(`decoded ${raw.length} bytes, not a whole number of ${width}x${height} frames`);
  return Array.from({ length: raw.length / size }, (_, k) => raw.subarray(k * size, (k + 1) * size));
}

function mean(plane: Buffer, stride: number, x: number, y: number, size: number): number {
  let sum = 0;
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) sum += plane[(y + row) * stride + x + col] ?? 0;
  return sum / (size * size);
}

/** Mean (Y, U, V) of the 8×8 luma patch at (x, y) (even) and its 4×4 chroma patch. */
export function patchYuv(frame: Buffer, width: number, height: number, x: number, y: number): [number, number, number] {
  if (x % 2 !== 0 || y % 2 !== 0 || x + 8 > width || y + 8 > height) throw new RangeError(`patch (${x},${y}) is not an even 8x8 inside ${width}x${height}`);
  const cw = width / 2;
  const ySize = width * height;
  const cSize = cw * (height / 2);
  const u = frame.subarray(ySize, ySize + cSize);
  const v = frame.subarray(ySize + cSize, ySize + 2 * cSize);
  return [mean(frame, width, x, y, 8), mean(u, cw, x / 2, y / 2, 4), mean(v, cw, x / 2, y / 2, 4)];
}

/** Mean luma of the whole frame. */
export function meanLuma(frame: Buffer, width: number, height: number): number {
  let sum = 0;
  for (let i = 0; i < width * height; i++) sum += frame[i] ?? 0;
  return sum / (width * height);
}
