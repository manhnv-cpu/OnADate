// T-111 phase 05 s6 (FR-005 AC 5): image clips in the real preview. A picture is drawn from the still main decodes through the export's
// own chain, so it is visible from its first frame during playback and when paused, with no blank slot at the cuts (`dropped === 0`).
import { expect, test } from '@playwright/test';
import { callMainHook, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeClip, makeTrack } from '../../support/project-builder';
import { dispose } from '../timeline/timeline-helpers';
import { centrePixelRgb, containsRed, hook, importWithProxies, loadComposition } from './preview-helpers';

const S = 1_000_000;
const PICTURES = ['img-landscape-4000x3000.jpg', 'img-portrait-exif6-4000x3000.jpg', 'img-portrait-3000x4000.jpg'];
const VIDEO = 'coded-1080p30-h264-10s.mp4';
let launched: LaunchedApp;

test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => dispose(launched));
test.setTimeout(240_000);

/** The grey 800x800 square (0x808080) sits in the middle of every fixture picture, whatever its orientation. */
const isGreyCentre = ([r, g, b]: [number, number, number]): boolean => [r, g, b].every((v) => Math.abs(v - 128) <= 24);
const centreIsGrey = async (): Promise<boolean> => isGreyCentre(centrePixelRgb(await launched.page.getByTestId('preview-canvas').screenshot()));

async function playToEnd(): Promise<{ fps: number; presented: number; dropped: number }> {
  const page = launched.page;
  await hook<number>(page, 'seekAndWait', 0);
  await expect.poll(centreIsGrey, { timeout: 20_000, intervals: [200] }).toBe(true); // the first picture (or video frame) is on screen
  await page.getByTestId('preview-play').click();
  await expect.poll(async () => (await hook<{ isPlaying: boolean }>(page, 'getPlaybackState')).isPlaying, { timeout: 10_000, intervals: [50] }).toBe(true);
  await expect.poll(async () => (await hook<{ isPlaying: boolean }>(page, 'getPlaybackState')).isPlaying, { timeout: 60_000, intervals: [250] }).toBe(false);
  const stats = await hook<{ fps: number; presented: number; dropped: number }>(page, 'getPreviewStats');
  process.stdout.write(`PREVIEW_IMAGE_STATS ${test.info().title} ${JSON.stringify(stats)}\n`);
  return stats;
}

async function threePictures() {
  const assets = await importWithProxies(launched, PICTURES);
  const list = PICTURES.flatMap((n) => assets.get(n) ?? []);
  if (list.length !== PICTURES.length) throw new Error('a picture was not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clips = list.map((a, i) => makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: i * 2 * S, sourceInUs: 0, sourceOutUs: 2 * S, audioEnabled: false }));
  await loadComposition(launched.page, { assets: list, tracks: [v1], clips });
}

test('test_previewImages_play_across_three_image_cuts_dropped_0', { tag: '@media' }, async () => {
  // Arrange: three 2 s pictures, hard cuts at 2 s and 4 s
  await threePictures();
  // Act: play the 6 s through the real transport
  const stats = await playToEnd();
  // Assert: frames were presented and none was dropped, cuts included
  expect(stats.presented).toBeGreaterThan(150);
  expect(stats.dropped).toBe(0);
});

test('test_previewImages_paused_frame_shows_image_not_black', { tag: '@media' }, async () => {
  // Arrange
  await threePictures();
  // Act: park the playhead inside the second picture
  await hook<number>(launched.page, 'seekAndWait', 3 * S);
  // Assert: the canvas centre becomes the picture's grey (the still arrives after one decode), not black
  await expect.poll(centreIsGrey, { timeout: 20_000, intervals: [200] }).toBe(true);
  expect((await hook<{ stillErrors?: number }>(launched.page, 'getPreviewDebug')).stillErrors).toBe(0);
});

test('test_previewImages_video_then_image_then_video_dropped_0', { tag: '@media' }, async () => {
  // Arrange: a 2 s picture, 2 s of video, a 2 s picture, 2 s of video again: video -> image and image -> video cuts, both ways.
  // Play starts on the picture on purpose: a play that starts on a VIDEO clip loses its first slot with or without any picture.
  // Measured (slot numbers read from the statistics, scratch instrumentation removed): the only dropped slot is the 1st or 2nd slot
  // of a video clip that starts a cut, in about 1 of 8 runs for a video -> video cut with no picture anywhere, and the same for
  // picture -> video; the picture side of every cut was never dropped. So the bound is one or two slots per video start
  // (2 starts = 4), while a picture that fails to show drops all of its 60 slots, which this bound still catches.
  const assets = await importWithProxies(launched, [VIDEO, PICTURES[0] ?? '']);
  const video = assets.get(VIDEO);
  const picture = assets.get(PICTURES[0] ?? '');
  if (!video || !picture) throw new Error('assets');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clips = [
    makeClip({ trackId: v1.id, assetId: picture.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2 * S, audioEnabled: false }),
    makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 2 * S, sourceInUs: 0, sourceOutUs: 2 * S, audioEnabled: false }),
    makeClip({ trackId: v1.id, assetId: picture.id, timelineStartUs: 4 * S, sourceInUs: 0, sourceOutUs: 2 * S, audioEnabled: false }),
    makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 6 * S, sourceInUs: 4 * S, sourceOutUs: 6 * S, audioEnabled: false }),
  ];
  await loadComposition(launched.page, { assets: [video, picture], tracks: [v1], clips });
  // Act
  const stats = await playToEnd();
  // Assert
  expect(stats.presented).toBeGreaterThan(230);
  expect(stats.dropped).toBeLessThanOrEqual(4);
});

test('test_previewImages_paused_on_video_and_two_pictures_decodes_all_and_shows_the_top_picture', { tag: '@media' }, async () => {
  // Arrange: a video on V1, a plain portrait JPEG on V2 and the EXIF-6 JPEG on V3 (it covers V2 exactly), all on screen at 4 s. The pictures
  // start at 3 s, outside the 2 s lookahead of the first position, so none is decoded before the seek. Paused at 4 s the pictures are asked
  // for at once (debounce 0, one decode after the other) and the video's own still after
  // 250 ms. Main cancels a running decode for a newer request, so without the gate (image-stills.ts) a video request that lands while a
  // picture decodes cancels it; the red marker (displayed top-left of the EXIF-6 picture) is the discriminator: no other layer has strong red.
  // On the development machine the decodes end inside the 250 ms debounce, so the race itself did not occur (this test also passes with the
  // gate's video side removed, tried 3 of 3 runs); the race is pinned by `image-stills-gate.test.ts`. This test checks the wiring in the real app:
  // both caches and the gate work together, 3 decodes, no failure, the top picture shown.
  const page = launched.page;
  const [plain, exif6] = [PICTURES[2] ?? '', PICTURES[1] ?? ''];
  const assets = await importWithProxies(launched, [VIDEO, plain, exif6]);
  const video = assets.get(VIDEO);
  const bottom = assets.get(plain);
  const top = assets.get(exif6);
  if (!video || !bottom || !top) throw new Error('assets');
  const [v1, v2, v3] = [0, 1, 2].map((order) => makeTrack('video', { order, name: `V${order + 1}` }));
  if (!v1 || !v2 || !v3) throw new Error('tracks');
  const clips = [
    makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 6 * S, audioEnabled: false }),
    makeClip({ trackId: v2.id, assetId: bottom.id, timelineStartUs: 3 * S, sourceInUs: 0, sourceOutUs: 3 * S, audioEnabled: false }),
    makeClip({ trackId: v3.id, assetId: top.id, timelineStartUs: 3 * S, sourceInUs: 0, sourceOutUs: 3 * S, audioEnabled: false }),
  ];
  await loadComposition(page, { assets: [video, bottom, top], tracks: [v1, v2, v3], clips });
  const before = (await callMainHook(launched.app, 'stillFrameCount')) as number;
  const markerIsRed = async (): Promise<boolean> => containsRed(await page.getByTestId('preview-canvas').screenshot());
  expect(await markerIsRed(), 'the picture is not on screen before the seek').toBe(false);
  // Act
  await hook<number>(page, 'seekAndWait', 4 * S);
  // Assert: the top picture arrives, 3 decodes ran in main (video + 2 pictures), and no video still failed
  await expect.poll(markerIsRed, { timeout: 20_000, intervals: [200] }).toBe(true);
  await expect.poll(async () => ((await callMainHook(launched.app, 'stillFrameCount')) as number) - before, { timeout: 20_000, intervals: [200] }).toBe(3);
  expect((await hook<{ stillErrors?: number }>(page, 'getPreviewDebug')).stillErrors).toBe(0);
  await page.waitForTimeout(1_000); // a cancelled picture would not come back at the same position
  expect(await markerIsRed()).toBe(true);
});
