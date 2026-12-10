// Self-check of the golden harness, independent of the 1080p preview/export gap: a 1080p source at the 720p preset is shrunk by swscale
// on both sides and drawn 1:1 by GL, so the two pictures must show the SAME frame (code) at every sample. Proves the capture time and the
// frame extraction agree before any SSIM number is trusted. The min SSIM is printed as GOLDEN_JSON (a reference for T-011, not an assert).
import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { expect, test } from '@playwright/test';
import { makeClip, makeTrack } from '../support/project-builder';
import { usToFrame } from '../../src/shared/time';
import { frameCodesOf } from './golden-codes';
import { goldenArtifactPaths, runGoldenCase } from './golden-harness';

const FIXTURE = 'coded-1080p30-h264-10s.mp4';
const tmpGolden = (): string[] => readdirSync(tmpdir()).filter((n) => n.startsWith('beto-golden-'));

test('test_golden_harness_720p_single_clip_20_preview_and_export_frame_codes_match', async () => {
  // Arrange
  const tmpBefore = tmpGolden();
  const startedAt = Date.now();
  // Act
  const result = await runGoldenCase({
    name: 'self-check-720p',
    fixtures: [FIXTURE],
    presetId: '720p',
    keepArtifacts: true,
    build: (assets) => {
      const asset = assets.get(FIXTURE);
      if (!asset) throw new Error('fixture not imported');
      const v1 = makeTrack('video', { order: 0, name: 'V1' });
      return { assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 10_000_000 })] };
    },
  });
  // Assert: 20 samples, and at each one both pictures carry the code of the timeline frame (source frame = timeline frame here)
  expect(result.ssims).toHaveLength(20);
  expect(result.artifactsDir).not.toBeNull();
  const mismatches: string[] = [];
  for (const { tUs } of result.ssims) {
    const paths = goldenArtifactPaths(result.artifactsDir ?? '', tUs, 30);
    const codes = await frameCodesOf(result.artifactsDir, tUs, 30, 1280, 720);
    if (codes.preview !== codes.export || codes.preview !== usToFrame(tUs, 30)) mismatches.push(`t=${tUs}: preview ${codes.preview} export ${codes.export} want ${usToFrame(tUs, 30)}`);
    expect(existsSync(paths.preview) && existsSync(paths.export)).toBe(true);
  }
  expect(mismatches).toEqual([]);
  expect(Math.abs(result.exportDurationUs - 10_000_000)).toBeLessThanOrEqual(33_334);
  expect(tmpGolden().filter((n) => !tmpBefore.includes(n))).toEqual([]);
  const mean = result.ssims.reduce((sum, s) => sum + s.ssim, 0) / result.ssims.length;
  process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'self-check-720p', min: result.min, mean, ms: Date.now() - startedAt, artifactsDir: result.artifactsDir })}\n`);
});
