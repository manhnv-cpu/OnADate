// Picture checks for the effects golden cases (P12): the mean RGB of a small patch of a PNG (preview capture or extracted export
// frame), read with the vendored ffmpeg. Absolute values catch a colour applied wrongly on both sides, which SSIM alone cannot.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
import { adjustYuv8 } from '../../src/shared/color-adjust-formula';
import type { ColorParams } from '../../src/shared/color-adjust-formula';
import { usToFrame } from '../../src/shared/time';
import { goldenArtifactPaths } from './golden-harness';
import type { GoldenResult } from './golden-harness';

const FFMPEG = resolve(__dirname, '../../vendor/ffmpeg/bin/ffmpeg');

/** Mean (R, G, B) of the `size`×`size` patch whose top-left corner is (x, y). */
export function patchRgb(png: string, x: number, y: number, size = 8): [number, number, number] {
  const args = ['-v', 'error', '-nostdin', '-i', png, '-vf', `crop=${size}:${size}:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'];
  const raw = execFileSync(FFMPEG, args, { maxBuffer: 1 << 20 });
  if (raw.length !== size * size * 3) throw new Error(`patch (${x},${y}) of ${png}: got ${raw.length} bytes, want ${size * size * 3}`);
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < raw.length; i += 3) {
    sum[0] += raw[i] ?? 0;
    sum[1] += raw[i + 1] ?? 0;
    sum[2] += raw[i + 2] ?? 0;
  }
  const n = size * size;
  return [sum[0] / n, sum[1] / n, sum[2] / n];
}

/** Every channel of `got` within `tol` of `want`. */
export const rgbWithin = (got: readonly number[], want: readonly number[], tol: number): boolean => got.length === want.length && got.every((v, i) => Math.abs(v - (want[i] ?? Number.NaN)) <= tol);

export type Rgb = readonly [number, number, number];
export type Yuv = readonly [number, number, number];

/** RGB of an 8-bit BT.709 limited-range YCbCr sample, not rounded, clamped to 0..255. */
export function yuv709ToRgb([y, u, v]: Yuv): [number, number, number] {
  const l = ((y - 16) * 255) / 219;
  const pb = ((u - 128) * 255) / 224;
  const pr = ((v - 128) * 255) / 224;
  const clamp = (n: number): number => Math.min(255, Math.max(0, n));
  return [clamp(l + 1.5748 * pr), clamp(l - 0.187324 * pb - 0.468124 * pr), clamp(l + 1.8556 * pb)];
}

/**
 * The RGB a source sample must show after the colour formula, from the formula alone (never from the shader or from a capture):
 * source YUV (as the fixture's encoder stored it) -> adjustYuv8 (the one reference, src/shared/color-adjust-formula.ts) -> BT.709 limited RGB.
 */
export function expectedRgb(srcYuv: Yuv, p: ColorParams): [number, number, number] {
  return yuv709ToRgb(adjustYuv8(...srcYuv, p));
}

/** A patch to measure in every kept picture pair: where, what RGB it must have (a number per frame, or null = not checked at that frame), how far off is fine. */
export interface PatchWant {
  name: string;
  x: number;
  y: number;
  want: Rgb | ((frame: number) => Rgb | null);
  tol: number;
}

const round1 = (v: readonly number[]): number[] => v.map((x) => Math.round(x * 10) / 10);

/**
 * Checks a golden result and returns what to assert on. First the harness must have measured EXACTLY the `sampleTimesUs` asked for, and at least
 * one (an empty list would make every threshold below true without measuring anything). Then every wanted patch on both sides of every kept
 * picture pair; `off` lists frame, side and measured RGB of each miss. Needs `keepArtifacts: true`.
 */
export function checkPatches(result: GoldenResult, name: string, sampleTimesUs: number[], wants: PatchWant[]): { frames: string; off: string[]; rgb: string } {
  expect(result.ssims.length, 'the harness measured no frame').toBeGreaterThan(0);
  expect(result.ssims.map((s) => s.tUs), 'measured frames differ from the ones asked for').toEqual(sampleTimesUs);
  const dir = result.artifactsDir;
  if (dir === null) throw new Error('artifacts were not kept');
  const frames = result.ssims.map((s) => `${usToFrame(s.tUs, 30)}:${s.ssim.toFixed(4)}`).join(' ');
  const off: string[] = [];
  const lines: string[] = [];
  for (const { tUs } of result.ssims) {
    const paths = goldenArtifactPaths(dir, tUs, 30);
    const frame = usToFrame(tUs, 30);
    for (const w of wants) {
      const want = typeof w.want === 'function' ? w.want(frame) : w.want;
      if (want === null) continue;
      const got = { preview: patchRgb(paths.preview, w.x, w.y), export: patchRgb(paths.export, w.x, w.y) };
      lines.push(`${frame}:${w.name}:${round1(got.preview).join('/')}|${round1(got.export).join('/')}`);
      for (const side of ['preview', 'export'] as const) {
        if (!rgbWithin(got[side], want, w.tol)) off.push(`frame ${frame} ${w.name} ${side} ${round1(got[side])} want ${round1(want)} ± ${w.tol}`);
      }
    }
  }
  const rgb = lines.join(' ');
  process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: name, min: result.min, artifactsDir: dir, frames, rgb })}\n`);
  return { frames, off, rgb };
}
