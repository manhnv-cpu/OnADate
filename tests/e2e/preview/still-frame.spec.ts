// Phase 09a in the real app: a 4K HEVC clip is previewed from its 720p proxy, but a capture at 1080p and a paused position take their
// picture from the ORIGINAL through main (media:stillFrame), the same frame the export would show. Frame n of the fixture paints code n.
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import { callMainHook, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeClip, makeTrack } from '../../support/project-builder';
import { dispose } from '../timeline/timeline-helpers';
import { capture, decodeCapturedCode, hook, importWithProxies, loadComposition, previewDebug } from './preview-helpers';

const HEVC_4K = 'coded-2160p30-hevc-vfr-60s.mp4';
const FROM_S = 20; // the clip plays the source from 20 s: source frame 600 is its first
let launched: LaunchedApp;

test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

const stillCount = async (): Promise<number> => (await callMainHook(launched.app, 'stillFrameCount')) as number;
const stillErrors = async (): Promise<number> => {
  const { stillErrors: count } = await hook<{ stillErrors?: number }>(launched.page, 'getPreviewDebug');
  if (typeof count !== 'number') throw new Error('getPreviewDebug reports no stillErrors: a missing counter must not pass as zero errors');
  return count;
};

async function load4kClip(): Promise<void> {
  const asset = (await importWithProxies(launched, [HEVC_4K])).get(HEVC_4K);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  await loadComposition(launched.page, { assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: FROM_S * 1_000_000, sourceOutUs: (FROM_S + 8) * 1_000_000, audioEnabled: false })] });
}

test('test_preview_capture_1080p_of_4k_clip_shows_target_frame_code_from_still', { tag: '@media' }, async () => {
  // Arrange
  test.setTimeout(240_000);
  await load4kClip();
  const before = await stillCount();
  // Act: timeline frame 137 captured at the preset size
  const png = await capture(launched.page, frameToUs(137, 30));
  // Assert: the source frame 20 s * 30 + 137, and it came from main's ffmpeg (not from the proxy)
  expect(await decodeCapturedCode(png, 1920, 1080)).toBe(FROM_S * 30 + 137);
  expect(await stillCount()).toBeGreaterThan(before);
  expect(await stillErrors()).toBe(0);
  expect((await previewDebug(launched.page)).glErrors).toBe(0);
});

test('test_preview_pause_on_4k_clip_fetches_a_still_after_the_debounce_and_play_fetches_none', { tag: '@media' }, async () => {
  // Arrange
  test.setTimeout(240_000);
  const page = launched.page;
  await load4kClip();
  const before = await stillCount();
  // Act 1: the user parks the playhead on frame 60
  await hook(page, 'seekAndWait', frameToUs(60, 30));
  // Assert 1: the proxy is on screen at once; after the debounce the original is decoded once
  await expect.poll(stillCount, { timeout: 10_000, intervals: [100] }).toBeGreaterThan(before);
  const parked = await stillCount();
  await page.waitForTimeout(600);
  expect(await stillCount()).toBe(parked);
  expect(await stillErrors()).toBe(0);
  // Act 2: play; no still is asked for while frames are running
  await page.getByTestId('preview-play').click();
  await page.waitForTimeout(1_200);
  // Assert 2
  expect(await stillCount()).toBe(parked);
  await page.getByTestId('preview-play').click();
});
