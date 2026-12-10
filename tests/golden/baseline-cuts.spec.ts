// NFR-004 base case: what the 1080p preview shows must match the export, frame by frame, on a project with cuts, two video tracks and a 4K source.
// V1 = A[0-4 s] at 0, A[6-10 s] at 4 s, B[10-14 s] at 8 s; V2 = B[20-23 s] at 2 s. 12 s, 16:9, 30 fps. A = 1080p H.264, B = 2160p HEVC VFR.
// The threshold is the AC's (0.95): do not lower it and do not skip this test. If it fails, the artifacts dir holds the failing picture pairs.
import { expect, test } from '@playwright/test';
import type { MediaAsset } from '../../src/shared/project/project-types';
import { makeClip, makeTrack } from '../support/project-builder';
import { frameToUs, usToFrame } from '../../src/shared/time';
import { evenSampleTimesUs } from './golden-frames';
import { frameCodesOf } from './golden-codes';
import { DEFAULT_MIN_SSIM, runGoldenCase } from './golden-harness';
import type { GoldenResult } from './golden-harness';

const A = 'coded-1080p30-h264-10s.mp4';
const B = 'coded-2160p30-hevc-vfr-60s.mp4';
const S = 1_000_000;

function buildCuts(assets: Map<string, MediaAsset>) {
  const [a, b] = [assets.get(A), assets.get(B)];
  if (!a || !b) throw new Error('fixtures not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2' });
  const clip = (trackId: string, assetId: string, startS: number, inS: number, outS: number) =>
    makeClip({ trackId, assetId, timelineStartUs: startS * S, sourceInUs: inS * S, sourceOutUs: outS * S });
  return {
    assets: [a, b],
    tracks: [v1, v2],
    clips: [clip(v1.id, a.id, 0, 0, 4), clip(v1.id, a.id, 4, 6, 10), clip(v1.id, b.id, 8, 10, 14), clip(v2.id, b.id, 2, 20, 23)],
  };
}

/** Source frame the export (and so the preview) must show at timeline frame k: V2 covers V1 on frames 60-149; fixtures paint code n on source frame n. */
function expectedCode(k: number): number {
  if (k >= 60 && k < 150) return 20 * 30 + (k - 60); // V2: B from 20 s at 2 s
  if (k < 120) return k; // V1: A from 0 at 0
  if (k < 240) return 6 * 30 + (k - 120); // V1: A from 6 s at 4 s
  return 10 * 30 + (k - 240); // V1: B from 10 s at 8 s
}

/** Both pictures of every sample carry the expected source frame code (an exact alignment check; SSIM alone can tolerate a one-frame shift). */
async function frameCodeMismatches(result: GoldenResult): Promise<string[]> {
  const bad: string[] = [];
  for (const { tUs } of result.ssims) {
    const k = usToFrame(tUs, 30);
    const codes = await frameCodesOf(result.artifactsDir, tUs, 30, 1920, 1080);
    if (codes.preview !== expectedCode(k) || codes.export !== expectedCode(k)) bad.push(`frame ${k}: preview ${codes.preview} export ${codes.export} want ${expectedCode(k)}`);
  }
  return bad;
}

test('test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095', async () => {
  // Arrange
  const startedAt = Date.now();
  // Act
  const result = await runGoldenCase({ name: 'baseline-cuts-1080p', fixtures: [A, B], presetId: '1080p', build: buildCuts, keepArtifacts: true });
  // Assert
  const mean = result.ssims.reduce((sum, s) => sum + s.ssim, 0) / result.ssims.length;
  const frames = result.ssims.map((s) => `${Math.round((s.tUs * 30) / S)}:${s.ssim.toFixed(4)}`).join(' ');
  process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'baseline-cuts-1080p', min: result.min, mean, ms: Date.now() - startedAt, artifactsDir: result.artifactsDir, frames })}\n`);
  expect(result.ssims.map((s) => s.tUs)).toEqual(evenSampleTimesUs(12 * S, 20, 30));
  expect(await frameCodeMismatches(result)).toEqual([]);
  expect(Math.abs(result.exportDurationUs - 12 * S)).toBeLessThanOrEqual(frameToUs(1, 30));
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
});

test('test_golden_two_tracks_cuts_1080p_boundary_frames_ssim_ge_095', async () => {
  // Arrange: the same composition, sampled on both sides of every cut (V2 starts at frame 60 and ends at 150, V1 cuts at 120 and 240)
  const startedAt = Date.now();
  const sampleTimesUs = [59, 60, 119, 120, 149, 150, 239, 240].map((k) => frameToUs(k, 30));
  // Act
  const result = await runGoldenCase({ name: 'baseline-cuts-1080p-boundaries', fixtures: [A, B], presetId: '1080p', build: buildCuts, sampleTimesUs, keepArtifacts: true });
  // Assert
  const frames = result.ssims.map((s) => `${Math.round((s.tUs * 30) / S)}:${s.ssim.toFixed(4)}`).join(' ');
  process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'baseline-cuts-1080p-boundaries', min: result.min, ms: Date.now() - startedAt, artifactsDir: result.artifactsDir, frames })}\n`);
  expect(result.ssims.map((s) => s.tUs)).toEqual(sampleTimesUs);
  expect(await frameCodeMismatches(result)).toEqual([]);
  expect(result.min, `per-frame SSIM (frame:ssim): ${frames}; failing pairs in ${result.artifactsDir}`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
});
