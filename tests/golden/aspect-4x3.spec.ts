// T-110 G6 / A6-3 (FR-006): a 4:3 project (1440x1080) exported with preset 720p-4x3 (960x720) from a 4:3 source clip.
// Preview and export must match (SSIM), the file is 960x720, the text sits where the project says (x 0.135, y 0.50) in BOTH pictures,
// and no black bars: every edge row and column of both pictures is picture, not padding. One run serves every test below.
import { expect, test } from '@playwright/test';
import type { GoldenResult } from './golden-harness';
import { goldenArtifactPaths, runGoldenCase } from './golden-harness';
import { frameToUs, usToFrame } from '../../src/shared/time';
import type { MediaAsset, TextStyle } from '../../src/shared/project/project-types';
import { makeClip, makeTextOverlay, makeTrack } from '../support/project-builder';
import { inkOf, lumaMean, pngSize } from './text-subtitle-pixels';

const FIXTURE_4X3 = 'coded-960x720p30-h264-5s.mp4';
const S = 1_000_000;
const WIDTH = 960;
const HEIGHT = 720;
const TEXT = 'my 2026';
// Where the project puts the text, and (separate literals, NOT shared with the project: a shared shift must be seen) where the ink must be.
const POSITION = { x: 0.135, y: 0.5, anchor: 'center' } as const;
const WANT_X = 0.135;
const WANT_Y = 0.5;
const STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.06, color: '#FFFFFFFF', background: null, align: 'center', bold: true, outlinePx: 3 };
/** The fixture's frame code (16 blocks in the top band) must have at least 5 white blocks in the sampled frames: the top row of the picture is then bright (mean >= 73), never mistaken for a black bar. Frames inside the text range 1-4 s = frames 30..119. */
const FRAMES = [31, 47, 55, 59, 61, 62, 79, 91, 107, 111];
const MATCH_MIN_SSIM = 0.98;
const EDGE_MIN_LUMA = 30;
const CENTRE_TOL_PX = 2;

let memo: Promise<GoldenResult> | null = null;
const golden = (): Promise<GoldenResult> => (memo ??= runGoldenCase({
  name: 'aspect-4x3',
  fixtures: [FIXTURE_4X3],
  presetId: '720p-4x3',
  keepArtifacts: true,
  minSsim: MATCH_MIN_SSIM,
  sampleTimesUs: FRAMES.map((k) => frameToUs(k, 30)),
  build: (assets: Map<string, MediaAsset>) => {
    const asset = assets.get(FIXTURE_4X3);
    if (!asset) throw new Error('4:3 fixture not imported');
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    const t1 = makeTrack('text', { order: 1, name: 'T1' });
    return {
      settings: { aspect: '4:3', width: 1440, height: 1080, fps: 30, sampleRate: 48000 },
      assets: [asset],
      tracks: [v1, t1],
      clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 5 * S })],
      textOverlays: [makeTextOverlay({ trackId: t1.id, text: TEXT, timelineStartUs: 1 * S, durationUs: 3 * S, style: STYLE, position: POSITION })],
    };
  },
}));

type Side = 'preview' | 'export';
const sides: Side[] = ['preview', 'export'];
const picture = (r: GoldenResult, tUs: number, side: Side): string => {
  if (r.artifactsDir === null) throw new Error('case ran without keepArtifacts');
  return goldenArtifactPaths(r.artifactsDir, tUs, 30)[side];
};
const perFrame = (r: GoldenResult): string => r.ssims.map((s) => `${usToFrame(s.tUs, 30)}:${s.ssim.toFixed(4)}`).join(' ');

test.describe('FR-006 4:3', () => {
  test('test_golden_4x3_preview_matches_export_min_ssim_0_98', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert
    process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'aspect-4x3', min: r.min, frames: perFrame(r) })}\n`);
    expect(r.ssims.map((s) => usToFrame(s.tUs, 30))).toEqual(FRAMES);
    expect(Math.abs(r.exportDurationUs - 5 * S)).toBeLessThanOrEqual(frameToUs(1, 30));
    expect(r.min, `per-frame SSIM: ${perFrame(r)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_4x3_export_is_960x720', { tag: '@media' }, async () => {
    // Arrange + Act: the pictures are what the preview captured at the preset size and what ffmpeg decoded from the exported file
    const r = await golden();
    // Assert: width and height read from the PNG headers, not from the preset table
    for (const { tUs } of r.ssims) for (const side of sides) expect(pngSize(picture(r, tUs, side)), `${side} ${usToFrame(tUs, 30)}`).toEqual({ width: WIDTH, height: HEIGHT });
  });

  test('test_golden_4x3_text_centre_within_2px_of_0_135_0_50', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert: the ink (black outline of the text) of every picture is centred on (0.135, 0.50) of the 4:3 frame, +-2 px; the scan stays left of x 0.4
    const problems: string[] = [];
    for (const { tUs } of r.ssims) {
      for (const side of sides) {
        const ink = inkOf(picture(r, tUs, side), { fromY: 0.4, toY: 0.6, fromX: 0, toX: 0.4 });
        const dx = Math.abs(ink.centreX - WANT_X) * WIDTH;
        const dy = Math.abs(ink.centreY - WANT_Y) * HEIGHT;
        if (!(ink.dark > 500) || dx > CENTRE_TOL_PX || dy > CENTRE_TOL_PX) problems.push(`${side} frame ${usToFrame(tUs, 30)}: ${ink.dark} dark px, centre off by ${dx.toFixed(2)} x ${dy.toFixed(2)} px (x ${ink.centreX.toFixed(4)} y ${ink.centreY.toFixed(4)})`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('test_golden_4x3_no_black_rows_or_columns_at_edges', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert: first and last row, first and last column of every picture are picture (mean luma > 30); letterbox padding would be 0
    const oneRow = 1 / HEIGHT;
    const oneCol = 1 / WIDTH;
    const problems: string[] = [];
    for (const { tUs } of r.ssims) {
      for (const side of sides) {
        const png = picture(r, tUs, side);
        const edges = {
          top: lumaMean(png, { fromY: 0, toY: oneRow }),
          bottom: lumaMean(png, { fromY: 1 - oneRow, toY: 1 }),
          left: lumaMean(png, { fromY: 0, toY: 1, fromX: 0, toX: oneCol }),
          right: lumaMean(png, { fromY: 0, toY: 1, fromX: 1 - oneCol, toX: 1 }),
        };
        for (const [edge, luma] of Object.entries(edges)) if (!(luma > EDGE_MIN_LUMA)) problems.push(`${side} frame ${usToFrame(tUs, 30)} ${edge}: mean luma ${luma.toFixed(1)}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
