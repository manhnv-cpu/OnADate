// Preview engine in the real app (P07): a real imported fixture (real proxy over beto-media://), WebGL compositing,
// captured at the preset resolution and read back through the frame code painted in every fixture frame.
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeClip, makeTrack } from '../../support/project-builder';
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

test('test_preview_seek_shows_frame_code_of_target_frame', { tag: '@media' }, async () => {
  // Arrange: one clip of the whole 10 s fixture on V1
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  await loadComposition(page, { assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 10_000_000 })] });
  // Act: frame 150 (5 s), captured at 1920x1080 (the preset size, not the on-screen canvas size)
  const png = await capture(page, frameToUs(150, 30));
  // Assert: the frame code decodes to exactly 150
  expect(await decodeCapturedCode(png, 1920, 1080)).toBe(150);
  expect((await previewDebug(page)).glErrors).toBe(0);
});

test('test_preview_upper_track_covers_lower', { tag: '@media' }, async () => {
  // Arrange: V2 (upper) plays the same fixture from 2 s, V1 (lower) from 0: at timeline 1 s they show frames 90 and 30
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2' });
  await loadComposition(page, {
    assets: [asset],
    tracks: [v1, v2],
    clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 6_000_000 }), makeClip({ trackId: v2.id, assetId: asset.id, sourceInUs: 2_000_000, sourceOutUs: 8_000_000 })],
  });
  // Act
  const png = await capture(page, 1_000_000);
  // Assert: the upper track is the one on screen
  expect(await decodeCapturedCode(png, 1920, 1080)).toBe(90);
});

test('test_preview_hidden_track_not_drawn', { tag: '@media' }, async () => {
  // Arrange: same two tracks, the upper one hidden
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2', hidden: true });
  await loadComposition(page, {
    assets: [asset],
    tracks: [v1, v2],
    clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 6_000_000 }), makeClip({ trackId: v2.id, assetId: asset.id, sourceInUs: 2_000_000, sourceOutUs: 8_000_000 })],
  });
  // Act
  const png = await capture(page, 1_000_000);
  // Assert: the lower track shows through
  expect(await decodeCapturedCode(png, 1920, 1080)).toBe(30);
});

test('test_preview_webgl_upload_from_beto_media_succeeds', { tag: '@media' }, async () => {
  // Arrange: texImage2D of a <video> served by beto-media:// must not be tainted (crossorigin + ACAO, P00 spike / P04 protocol)
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  await loadComposition(page, { assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: 0, sourceOutUs: 4_000_000 })] });
  // Act
  const ms = await hook<number>(page, 'seekAndWait', 1_000_000);
  // Assert: the frame arrived, with no WebGL error and the context alive
  expect(ms).toBeGreaterThan(0);
  expect(ms).toBeLessThan(3000);
  const debug = await previewDebug(page);
  expect(debug.glErrors).toBe(0);
  expect(debug.contextLost).toBe(false);
});

test('test_preview_cut_between_touching_clips_shows_the_first_frame_of_the_next_clip', { tag: '@media' }, async () => {
  // Arrange: A plays source 0-2 s, B follows at 2 s and plays source 5-7 s (frames 150-209)
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  await loadComposition(page, {
    assets: [asset],
    tracks: [v1],
    clips: [makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2_000_000 }), makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 2_000_000, sourceInUs: 5_000_000, sourceOutUs: 7_000_000 })],
  });
  // Act: the last frame of A (frame 59), then the first frame of B (timeline frame 60 = source frame 150)
  const lastOfA = await decodeCapturedCode(await capture(page, frameToUs(59, 30)), 1920, 1080);
  const firstOfB = await decodeCapturedCode(await capture(page, frameToUs(60, 30)), 1920, 1080);
  // Assert
  expect(lastOfA).toBe(59);
  expect(firstOfB).toBe(150);
});
