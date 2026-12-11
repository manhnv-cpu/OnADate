// Preview engine in the real app (P07 fix rounds 1-2): a recycled <video> must show the NEW clip (H1), the picture must come
// back after the WebGL context is lost and restored by the driver (M5), and a canvas can host a second engine after the first
// one was disposed (R-1, React StrictMode).
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeClip, makeTrack } from '../../support/project-builder';
import { loadBlankProject } from '../support/media-import';
import { dispose } from '../timeline/timeline-helpers';
import { capture, decodeCapturedCode, hook, importWithProxies, loadComposition, previewDebug } from './preview-helpers';

const CODED = 'coded-1080p30-h264-10s.mp4';
let launched: LaunchedApp;

test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_preview_recycled_video_element_shows_the_new_clip_not_the_previous_one', { tag: '@media' }, async () => {
  // Arrange: six 1.5 s clips on one track (cap = 2 elements), each playing a different part of the source, last part first
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clips = Array.from({ length: 6 }, (_, i) =>
    makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: i * 1_500_000, sourceInUs: (5 - i) * 1_500_000, sourceOutUs: (6 - i) * 1_500_000 }),
  );
  await loadComposition(page, { assets: [asset], tracks: [v1], clips });
  // Act: clip 1 at its start (source 7.5 s = frame 225), then 0.2 s into clip 4 (source 3.2 s = frame 96): the pool hands
  // clip 1's element to clip 4, and both pictures are the first one the decoder presents for their element
  const first = await decodeCapturedCode(await capture(page, 0), 1920, 1080);
  const recycled = await decodeCapturedCode(await capture(page, frameToUs(141, 30)), 1920, 1080);
  // Assert
  expect(first).toBe(225);
  expect(recycled).toBe(96);
  expect((await previewDebug(page)).poolElements).toBeLessThanOrEqual(2);
});

test('test_preview_context_lost_and_restored_draws_the_frame_again', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  await loadComposition(page, { assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 10_000_000 })] });
  expect(await decodeCapturedCode(await capture(page, frameToUs(150, 30)), 1920, 1080)).toBe(150);
  // Act: the driver takes the context away
  await hook(page, 'losePreviewContext');
  await expect.poll(async () => (await previewDebug(page)).contextLost, { timeout: 5_000 }).toBe(true);
  // Assert 1: a capture while lost fails with a typed error instead of returning a blank or stale picture
  await expect(capture(page, frameToUs(90, 30))).rejects.toThrow(/PREVIEW_GL_UNAVAILABLE/);
  // Act: the driver gives it back
  await hook(page, 'restorePreviewContext');
  await expect.poll(async () => (await previewDebug(page)).contextLost, { timeout: 5_000 }).toBe(false);
  // Assert 2: the program and textures were rebuilt; a new frame and the old frame number both decode
  expect(await decodeCapturedCode(await capture(page, frameToUs(90, 30)), 1920, 1080)).toBe(90);
  expect(await decodeCapturedCode(await capture(page, frameToUs(150, 30)), 1920, 1080)).toBe(150);
  expect((await previewDebug(page)).glErrors).toBe(0);
});

test('test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context', async () => {
  // Arrange: a project is open, so the panel's canvas and engine exist (React StrictMode runs effect, cleanup, effect on that canvas in dev builds)
  await loadBlankProject(launched, 'preview remount');
  const page = launched.page;
  await expect.poll(async () => (await previewDebug(page)).projectId !== '', { timeout: 10_000 }).toBe(true);
  // Act: dispose the engine, then create a new one on the same canvas
  const second = await hook<{ contextLost: boolean; glErrors: number }>(page, 'remountPreviewEngine');
  // Assert: the second engine got a live context (before the fix: PREVIEW_GL_UNAVAILABLE, the whole tree lost in `npm run dev`)
  expect(second).toEqual({ contextLost: false, glErrors: 0 });
});
