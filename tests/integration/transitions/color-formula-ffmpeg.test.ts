// P12a: the shared colour formula (adjustYuv8) equals what the vendored LGPL ffmpeg does with the filters colorFilterParts writes.
// Input = one 256x2 yuv420p frame built here: Y = 0..255 on both rows, U and V = two ramps over the legal 16..240 (one per 2x2 block).
// Y must match exactly, U/V within 1 (hue works with 16-bit fixed point sin/cos tables). Chroma stays in 16..240 because lutyuv's
// default `u`/`v` expression is `clipval`: it clamps chroma to 16..240 whenever lutyuv runs (measured below). The preview never feeds
// chroma outside that range (BT.709 limited from RGB), so the formula does not model it.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { adjustYuv8, colorFilterParts } from '@shared/color-adjust-formula';
import type { ColorParams } from '@shared/color-adjust-formula';
import { FFMPEG } from './frame-analysis';

const W = 256;
const H = 2;

function rampFrame(): Buffer {
  const y = Buffer.alloc(W * H);
  for (let row = 0; row < H; row++) for (let x = 0; x < W; x++) y[row * W + x] = x;
  const u = Buffer.alloc(W / 2);
  const v = Buffer.alloc(W / 2);
  for (let i = 0; i < W / 2; i++) {
    u[i] = 16 + Math.round((i * 224) / 127); // 16..240
    v[i] = 240 - Math.round((i * 224) / 127); // 240..16
  }
  return Buffer.concat([y, u, v]);
}

function runVendored(input: Buffer, vf: string): Buffer {
  const args = ['-v', 'error', '-nostdin', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${W}x${H}`, '-i', 'pipe:0', '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'];
  return execFileSync(FFMPEG, args, { input, maxBuffer: 1 << 20 });
}

const SETS: ColorParams[] = [
  { brightness: 0.1, contrast: 1.3, saturation: 1.7 },
  { brightness: -0.3, contrast: 0.5, saturation: 0.5 },
  { brightness: 0.5, contrast: 2, saturation: 3 },
  { brightness: -1, contrast: 0, saturation: 0 },
  { brightness: 1, contrast: 2, saturation: 0 },
  { brightness: 0, contrast: 1.25, saturation: 1 },
];

describe('colour formula vs vendored ffmpeg', () => {
  it.each(SETS)('test_colorFormula_matches_vendored_lutyuv_hue_on_ramp_y_exact_uv_le_1 (%o)', (p) => {
    // Arrange
    const input = rampFrame();
    const vf = colorFilterParts(p).join(',');
    // Act
    const out = runVendored(input, vf);
    // Assert: same size, Y identical sample by sample, U/V within 1
    expect(out.length).toBe(input.length);
    let yDiff = 0;
    let uvDiff = 0;
    for (let i = 0; i < W * H; i++) yDiff = Math.max(yDiff, Math.abs((out[i] ?? -1) - adjustYuv8(input[i] ?? 0, 128, 128, p)[0]));
    for (let i = 0; i < W / 2; i++) {
      const u = input[W * H + i] ?? 0;
      const v = input[W * H + W / 2 + i] ?? 0;
      const [, eu, ev] = adjustYuv8(128, u, v, p);
      uvDiff = Math.max(uvDiff, Math.abs((out[W * H + i] ?? -1) - eu), Math.abs((out[W * H + W / 2 + i] ?? -1) - ev));
    }
    expect(yDiff).toBe(0);
    expect(uvDiff).toBeLessThanOrEqual(1);
  });

  it('test_colorFormula_vendored_lutyuv_clamps_untouched_chroma_to_16_240', () => {
    // Arrange: U = 0 and V = 255 everywhere (outside the legal range), brightness only
    const input = rampFrame();
    input.fill(0, W * H, W * H + W / 2);
    input.fill(255, W * H + W / 2);
    // Act
    const out = runVendored(input, colorFilterParts({ brightness: 0.1, contrast: 1, saturation: 1 }).join(','));
    // Assert: the known gap between ffmpeg and adjustYuv8 (which would keep 0 and 255), documented for the reviewer
    expect([out[W * H], out[W * H + W / 2]]).toEqual([16, 240]);
  });
});
