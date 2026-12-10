// Golden (NFR-004) for the effects: a clip with colour (AC-026) or a transition (AC-027, AC-028) looks the same in the preview and in the export
// (SSIM >= 0.95 per frame) AND both show the formula's pixels. SSIM alone cannot tell, so absolute patch values (mean RGB of 8x8 patches of the kept
// picture pairs, effects-pixels.ts checkPatches) are checked too. Every case also has to measure exactly the frames it asked for.
// Colour: (1) B 0.2, C 1.5, S 1.5 on the coded fixture's flat background; (2) B -0.1, C 0.6, S 0.8 on the pure red, blue and yellow bars of testsrc2
// (R != B: luma weights and both chroma scales matter, red is what the V scale shows); (3) a 16:9 clip in the 9:16 frame, whose bars get the colour (D3).
// Transitions: (4) 4K HEVC 30 fps crossfaded into 1080p60, no colour; (5) the same with colour on A, pixels across the overlap; (6) fade from and to black.
// Expected colour values come from the formula (expectedRgb in effects-pixels.ts), not from a capture. The SSIM threshold is the AC's: do not lower it.
// Note on (3): the preview capture draws export-filtered stills (letterbox already baked in, gl-compositor.ts `layer.still`), so it proves the bars
// are coloured in both pictures but NOT the shader's `inside` branch of live playback (that one is guarded by the string test in color-adjust-pass.test.ts).
import { expect, test } from '@playwright/test';
import type { Effect, MediaAsset, ProjectV1 } from '../../src/shared/project/project-types';
import type { ColorParams } from '../../src/shared/color-adjust-formula';
import { frameToUs } from '../../src/shared/time';
import { makeClip, makeTrack, makeTransition, nextId } from '../support/project-builder';
import { evenSampleTimesUs } from './golden-frames';
import { DEFAULT_MIN_SSIM, runGoldenCase } from './golden-harness';
import type { GoldenCase } from './golden-harness';
import { checkPatches, expectedRgb } from './effects-pixels';
import type { PatchWant, Rgb } from './effects-pixels';
import { framesInRange, framesToUs } from './text-subtitle-cases';

const S = 1_000_000;
const CODED = 'coded-1080p30-h264-10s.mp4';
const BARS = 'silent-video-1080p30-5s.mp4';
const HEVC_4K = 'coded-2160p30-hevc-vfr-60s.mp4';
const H264_60 = 'coded-1080p60-h264-10s.mp4';
const SETTINGS_9_16 = { aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 } as const;
const BG = { x: 960, y: 810 }; // the coded fixtures' flat background, RGB (128,160,128); the moving stripes stay at x <= 630

const colourEffect = (p: ColorParams): Effect[] => [{ id: nextId(), kind: 'colorAdjust', brightness: p.brightness, contrast: p.contrast, saturation: p.saturation }];
const fixture = (assets: Map<string, MediaAsset>, name: string): MediaAsset => {
  const a = assets.get(name);
  if (!a) throw new Error(`fixture ${name} not imported`);
  return a;
};

/** One clip of `name` (source 0-3 s at timeline 0 on V1) with a colorAdjust effect; `vertical` = a 9:16 project. */
const colouredClip =
  (name: string, p: ColorParams, vertical = false): GoldenCase['build'] =>
  (assets): Partial<ProjectV1> => {
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    const clip = makeClip({ trackId: v1.id, assetId: fixture(assets, name).id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 3 * S, effects: colourEffect(p) });
    return { ...(vertical ? { settings: SETTINGS_9_16 } : {}), assets: [fixture(assets, name)], tracks: [v1], clips: [clip] };
  };

/** A = the 4K clip (source 0-3 s) at 0, B = the 1080p60 clip (source 0-3 s) at 2 s, crossfade 1 s; `effectsA` = colour on A. */
const crossfadePair =
  (effectsA: Effect[]): GoldenCase['build'] =>
  (assets): Partial<ProjectV1> => {
    const [a, b] = [fixture(assets, HEVC_4K), fixture(assets, H264_60)];
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    const clipA = makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 3 * S, effects: effectsA });
    const clipB = makeClip({ trackId: v1.id, assetId: b.id, timelineStartUs: 2 * S, sourceInUs: 0, sourceOutUs: 3 * S });
    return { assets: [a, b], tracks: [v1], clips: [clipA, clipB], transitions: [makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: S })] };
  };

test('test_golden_color_b02_c15_s15_1080p_20_frames_ssim_ge_095_patch_rgb_186_234_187', async () => {
  // Arrange: the flat background at (960,810), RGB (128,160,128) untouched, must read (186,234,187) ± 5; frames 1..88 keep the stripes at x <= 616
  const sampleTimesUs = evenSampleTimesUs(3 * S, 20, 30);
  const p: ColorParams = { brightness: 0.2, contrast: 1.5, saturation: 1.5 };
  // Act
  const result = await runGoldenCase({ name: 'effects-colour-1080p', fixtures: [CODED], presetId: '1080p', build: colouredClip(CODED, p), sampleTimesUs, keepArtifacts: true });
  const { frames, off, rgb } = checkPatches(result, 'effects-colour-1080p', sampleTimesUs, [{ name: 'bg', ...BG, want: [186, 234, 187], tol: 5 }]);
  // Assert
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(off, `patch RGB per frame (preview|export): ${rgb}`).toEqual([]);
});

test('test_golden_color_b_neg01_c06_s08_testsrc2_bars_ssim_ge_095_red_blue_yellow_patch_rgb_from_formula', async () => {
  // Arrange: flat pure colours in every frame: red (255,0,0) at (150,200), blue (0,0,255) at (1050,300), yellow (255,255,0) at (700,300). The encoder stored
  // them as YUV (62,102,239), (31,239,117) and (218,16,138) (read back from the file with the vendored ffmpeg). Expected = expectedRgb, by hand:
  // blue: Y' = trunc((31-128)*0.6 + 102.5) = 44, U' = round(128 + 0.8*111) = 217, V' = round(128 - 0.8*11) = 119 -> RGB (16.5, 18.4, 220.6);
  // yellow: Y' = 156, U' = 38, V' = 136 -> RGB (177.4, 177.9, 0); red: Y' = 62, U' = 107, V' = 217 -> RGB (213.1, 10.6, 9.2).
  // Mutants: the BT.601 blue scale moves blue's B by +8.4, swapped R/B luma weights move G by +-34, the BT.601 V scale 1.402 moves red's R by about +18.
  const p: ColorParams = { brightness: -0.1, contrast: 0.6, saturation: 0.8 };
  const wants: PatchWant[] = [
    { name: 'blue', x: 1050, y: 300, want: expectedRgb([31, 239, 117], p), tol: 4 },
    { name: 'yellow', x: 700, y: 300, want: expectedRgb([218, 16, 138], p), tol: 4 },
    { name: 'red', x: 150, y: 200, want: expectedRgb([62, 102, 239], p), tol: 4 },
  ];
  const sampleTimesUs = evenSampleTimesUs(3 * S, 8, 30);
  // Act
  const result = await runGoldenCase({ name: 'effects-colour-bars-1080p', fixtures: [BARS], presetId: '1080p', build: colouredClip(BARS, p), sampleTimesUs, keepArtifacts: true });
  const { frames, off, rgb } = checkPatches(result, 'effects-colour-bars-1080p', sampleTimesUs, wants);
  // Assert
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(off, `patch RGB per frame (preview|export): ${rgb}`).toEqual([]);
});

test('test_golden_color_b025_c12_s05_vertical1080_letterbox_bars_ssim_ge_095_bars_rgb_47_7_both_sides', async () => {
  // Arrange: the 1080p clip in the 1080x1920 frame has black bars above (y < 656) and below (y > 1263). Black is YUV (16,128,128); the colour
  // makes Y' = trunc((16-128)*1.2 + 191.75) = 57 and leaves the chroma at 128, so the bars read grey (57-16)*255/219 = 47.7 (RGB 47.7 each), not 0.
  // Measured deviation 3.7 in two runs (the export's chroma is 127-129), over the 3.5 line, so the window is ±6 (it was ±5); the mutants that matter read 0 (cost: 48 levels).
  const p: ColorParams = { brightness: 0.25, contrast: 1.2, saturation: 0.5 };
  const want = expectedRgb([16, 128, 128], p);
  const wants: PatchWant[] = [
    { name: 'top-bar', x: 500, y: 200, want, tol: 6 },
    { name: 'bottom-bar', x: 500, y: 1700, want, tol: 6 },
  ];
  const sampleTimesUs = evenSampleTimesUs(3 * S, 4, 30);
  // Act
  const result = await runGoldenCase({ name: 'effects-colour-letterbox-vertical', fixtures: [CODED], presetId: 'vertical1080', build: colouredClip(CODED, p, true), sampleTimesUs, keepArtifacts: true });
  const { frames, off, rgb } = checkPatches(result, 'effects-colour-letterbox-vertical', sampleTimesUs, wants);
  // Assert
  expect(want.map((v) => Math.round(v * 10) / 10)).toEqual([47.7, 47.7, 47.7]);
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(off, `patch RGB per frame (preview|export): ${rgb}`).toEqual([]);
});

test('test_golden_crossfade_4k_hevc30_to_1080p60_1s_project30_20_frames_in_transition_ssim_ge_095', async () => {
  // Arrange: A 0-3 s, B 2-5 s, the overlap is frames 60..89; 20 frames spread over [61, 88]
  const sampleTimesUs = framesToUs(framesInRange(60, 90, 20));
  // Act
  const result = await runGoldenCase({ name: 'crossfade-4k-1080p60', fixtures: [HEVC_4K, H264_60], presetId: '1080p', build: crossfadePair([]), sampleTimesUs, keepArtifacts: true });
  const { frames } = checkPatches(result, 'crossfade-4k-1080p60', sampleTimesUs, []);
  // Assert
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(Math.abs(result.exportDurationUs - 5 * S)).toBeLessThanOrEqual(frameToUs(1, 30));
});

test('test_golden_crossfade_colour_A_patch_rgb_frames_60_75_89_90', async () => {
  // Arrange: A with colour (0.2, 1.5, 1.5) reads (186,234,187), B plain (128,160,128); frame k of the overlap mixes B with weight (k - 60) / 30
  const mix = (a: Rgb, b: Rgb, w: number): Rgb => [a[0] * (1 - w) + b[0] * w, a[1] * (1 - w) + b[1] * w, a[2] * (1 - w) + b[2] * w];
  const coloured: Rgb = [186, 234, 187];
  const plain: Rgb = [128, 160, 128];
  const wants: PatchWant[] = [{ name: 'bg', ...BG, want: (frame) => mix(coloured, plain, Math.min(1, Math.max(0, (frame - 60) / 30))), tol: 6 }];
  const sampleTimesUs = framesToUs([60, 75, 89, 90]);
  // Act
  const effects = colourEffect({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  const result = await runGoldenCase({ name: 'crossfade-colour-a', fixtures: [HEVC_4K, H264_60], presetId: '1080p', build: crossfadePair(effects), sampleTimesUs, keepArtifacts: true });
  const { frames, off, rgb } = checkPatches(result, 'crossfade-colour-a', sampleTimesUs, wants);
  // Assert: (186,234,187) (157,197,157) (130,162,130) (128,160,128) ± 6 on both sides
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(off, `patch RGB per frame (preview|export): ${rgb}`).toEqual([]);
});

test('test_golden_fade_black_frames_1_15_28_61_75_88_ssim_ge_095_patch_rgb', async () => {
  // Arrange: one 3 s clip with a 1 s fade from black and a 1 s fade to black. Frame 15 is 15/29 of the way up, frame 75 is (89-75)/29 of the way down.
  const build: GoldenCase['build'] = (assets) => {
    const asset = fixture(assets, CODED);
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 3 * S });
    const transitions = [
      makeTransition({ trackId: v1.id, kind: 'fadeFromBlack', fromClipId: null, toClipId: clip.id, durationUs: S }),
      makeTransition({ trackId: v1.id, kind: 'fadeToBlack', fromClipId: clip.id, toClipId: null, durationUs: S }),
    ];
    return { assets: [asset], tracks: [v1], clips: [clip], transitions };
  };
  const wants: PatchWant[] = [{ name: 'bg', ...BG, want: (frame) => (frame === 15 ? [66, 83, 66] : frame === 75 ? [62, 77, 62] : null), tol: 5 }];
  const sampleTimesUs = framesToUs([1, 15, 28, 61, 75, 88]);
  // Act
  const result = await runGoldenCase({ name: 'fade-black', fixtures: [CODED], presetId: '1080p', build, sampleTimesUs, keepArtifacts: true });
  const { frames, off, rgb } = checkPatches(result, 'fade-black', sampleTimesUs, wants);
  // Assert
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
  expect(off, `patch RGB per frame (preview|export): ${rgb}`).toEqual([]);
});
