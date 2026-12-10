// AC-026 (export part): a clip with colour is exported with the shared formula (src/shared/color-adjust-formula.ts, adjustYuv8).
// Absolute YUV of 8x8 patches, always against the plain export of the same project: the coded fixture's flat background at (960,810)
// (scripts/fixtures/frame-code.mjs), the testsrc2 colour bars of silent-video-1080p30-5s.mp4 (flat, pure colours), and the black bars
// of a 16:9 clip in a 9:16 frame, which the colour must reach too (plan P12 D3: colour is applied after `pad`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adjustYuv8 } from '@shared/color-adjust-formula';
import type { ColorParams } from '@shared/color-adjust-formula';
import type { Effect, ProjectSettings, ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeProject, makeTrack, nextId } from '../../support/project-builder';
import { setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { decodeYuvFrames, patchYuv } from './frame-analysis';

type Yuv = [number, number, number];
const S = 1_000_000;
const SETTINGS_9_16: ProjectSettings = { aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 };
let h: ExportHarness;

const colour = (p: ColorParams): Effect[] => [{ id: nextId(), kind: 'colorAdjust', brightness: p.brightness, contrast: p.contrast, saturation: p.saturation }];

/** `fixture`, source 0-3 s at timeline 0 on V1, with `effects`; `vertical` = a 9:16 project. */
function project(fixture: string, effects: Effect[], vertical = false): ProjectV1 {
  const asset = fixture.startsWith('silent') ? h.asset(fixture, { hasAudio: false, durationUs: 5 * S }) : h.asset(fixture);
  const v1 = makeTrack('video', { order: 0 });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 3 * S, effects });
  return makeProject({ ...(vertical ? { settings: SETTINGS_9_16 } : {}), assets: [asset], tracks: [v1], clips: [clip] });
}

/** Mean YUV of every (x, y) patch in frames 15/45/75 of the export (90 frames of `width`x`height`), flattened frame by frame. */
async function patches(p: ProjectV1, o: { out: string; presetId: '1080p' | 'vertical1080'; width: number; height: number; at: [number, number][] }): Promise<Yuv[]> {
  const r = await h.run(p, { out: o.out, presetId: o.presetId });
  if (!r.outcome.done) throw new Error(`export failed: ${r.outcome.error.code}`);
  const frames = decodeYuvFrames(r.output, o.width, o.height);
  expect(frames.length).toBe(90);
  return [15, 45, 75].flatMap((f) => o.at.map(([x, y]) => patchYuv(frames[f] ?? Buffer.alloc(0), o.width, o.height, x, y)));
}

const within = (got: Yuv, want: Yuv, tol: number): boolean => got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);
const offTarget = (got: Yuv[], want: Yuv[], tol: number): string[] => got.flatMap((g, i) => (within(g, want[i % want.length] ?? [0, 0, 0], tol) ? [] : [`#${i} got ${JSON.stringify(g)} want ${JSON.stringify(want[i % want.length])}`]));

describe('colour adjust export (AC-026)', () => {
  beforeAll(() => {
    h = setupExportHarness();
  });
  afterAll(() => h.cleanup());

  it('test_export_color_b02_c15_s15_patch_960_810_yuv_206_112_108_pm_3', async () => {
    // Arrange
    const coloured = project('coded-1080p30-h264-10s.mp4', colour({ brightness: 0.2, contrast: 1.5, saturation: 1.5 }));
    const plain = project('coded-1080p30-h264-10s.mp4', []);
    const at: [number, number][] = [[960, 810]];
    // Act
    const a = await patches(coloured, { out: 'colour.mp4', presetId: '1080p', width: 1920, height: 1080, at });
    const b = await patches(plain, { out: 'plain.mp4', presetId: '1080p', width: 1920, height: 1080, at });
    // Assert: the plain patch is the fixture's (146, 117, 115), the coloured one the formula's (206, 112, 108) ± 3
    expect(offTarget(b, [[146, 117, 115]], 3)).toEqual([]);
    expect(offTarget(a, [[206, 112, 108]], 3)).toEqual([]);
  }, 300_000);

  it('test_export_color_b_neg01_c06_s08_blue_and_yellow_bars_yuv_equal_formula_pm_2', async () => {
    // Arrange: bars at (1050,300) blue (R,G,B)=(0,0,255) and (700,300) yellow (255,255,0); the encoder stored them as YUV (31,239,117) and (218,16,138)
    const p: ColorParams = { brightness: -0.1, contrast: 0.6, saturation: 0.8 };
    const bars: Yuv[] = [[31, 239, 117], [218, 16, 138]];
    const at: [number, number][] = [[1050, 300], [700, 300]];
    // Act
    const a = await patches(project('silent-video-1080p30-5s.mp4', colour(p)), { out: 'bars-colour.mp4', presetId: '1080p', width: 1920, height: 1080, at });
    const b = await patches(project('silent-video-1080p30-5s.mp4', []), { out: 'bars-plain.mp4', presetId: '1080p', width: 1920, height: 1080, at });
    // Assert: expected = adjustYuv8 of the bar's own YUV, i.e. Y' = trunc((Y-128)*0.6 + 102.5), U',V' = round(128 + 0.8*(U,V-128)): blue (44, 217, 119), yellow (156, 38, 136)
    expect(offTarget(b, bars, 2)).toEqual([]);
    expect(offTarget(a, bars.map(([y, u, v]) => adjustYuv8(y, u, v, p)), 2)).toEqual([]);
  }, 300_000);

  it('test_export_color_b025_c12_s05_letterbox_bars_yuv_57_128_128_pm_2_plain_16_128_128', async () => {
    // Arrange: a 16:9 clip in the 1080x1920 frame has black bars above (y < 656) and below (y > 1263); (500,200) and (500,1700) are inside them
    const p: ColorParams = { brightness: 0.25, contrast: 1.2, saturation: 0.5 };
    const at: [number, number][] = [[500, 200], [500, 1700]];
    const o = { presetId: 'vertical1080' as const, width: 1080, height: 1920, at };
    // Act
    const a = await patches(project('coded-1080p30-h264-10s.mp4', colour(p), true), { ...o, out: 'bars-v-colour.mp4' });
    const b = await patches(project('coded-1080p30-h264-10s.mp4', [], true), { ...o, out: 'bars-v-plain.mp4' });
    // Assert: black is (16,128,128); the colour reaches the bars: Y' = trunc((16-128)*1.2 + 191.75) = 57, chroma stays 128 (X1: colour before pad leaves the bars black)
    expect(adjustYuv8(16, 128, 128, p)).toEqual([57, 128, 128]);
    expect(offTarget(b, [[16, 128, 128]], 2)).toEqual([]);
    expect(offTarget(a, [[57, 128, 128]], 2)).toEqual([]);
  }, 300_000);
});
