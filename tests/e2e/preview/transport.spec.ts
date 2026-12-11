// Transport, keys, ruler scrub and pool bounds of the preview in the real app (a real imported fixture and its proxy).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeClip, makeTrack } from '../../support/project-builder';
import { PX_PER_SECOND, dispose } from '../timeline/timeline-helpers';
import { hook, importWithProxies, loadComposition, previewDebug } from './preview-helpers';

const CODED = 'coded-1080p30-h264-10s.mp4';
interface Playback {
  playheadUs: number;
  isPlaying: boolean;
}
const playback = (page: Page): Promise<Playback> => hook<Playback>(page, 'getPlaybackState');

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

/** One V1 track with `clipCount` clips of `clipUs` each, back to back, all from the 10 s fixture (+ an audio-bearing proxy). */
async function openClips(clipCount: number, clipUs: number): Promise<void> {
  const page = launched.page;
  const asset = (await importWithProxies(launched, [CODED])).get(CODED);
  if (!asset) throw new Error('asset');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clips = Array.from({ length: clipCount }, (_, i) => makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: i * clipUs, sourceInUs: 0, sourceOutUs: clipUs }));
  await loadComposition(page, { assets: [asset], tracks: [v1], clips });
  await expect(page.getByTestId('preview-play')).toBeEnabled();
}

test('test_preview_play_button_advances_playhead_through_web_audio_and_pause_stops_it', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  await openClips(1, 10_000_000);
  // Act: play for about a second
  await page.getByTestId('preview-play').click();
  await expect.poll(async () => (await playback(page)).playheadUs, { timeout: 10_000 }).toBeGreaterThan(900_000);
  const debug = await previewDebug(page);
  await page.getByTestId('preview-play').click();
  const stoppedAt = (await playback(page)).playheadUs;
  await page.waitForTimeout(400);
  // Assert: the sound goes through the audio graph, the clock really ran, and pause froze it
  expect(debug.audioState).toBe('running');
  expect(debug.audioSources).toBeGreaterThanOrEqual(1);
  expect(stoppedAt).toBeLessThan(4_000_000);
  expect(await playback(page)).toEqual({ playheadUs: (await playback(page)).playheadUs, isPlaying: false });
  expect((await playback(page)).playheadUs).toBeGreaterThanOrEqual(stoppedAt);
  expect((await playback(page)).playheadUs - stoppedAt).toBeLessThan(40_000);
  await expect(page.getByTestId('preview-play')).toHaveAttribute('aria-pressed', 'false');
});

test('test_preview_space_key_toggles_play', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  await openClips(1, 10_000_000);
  await page.getByTestId('preview-canvas').click(); // focus on a non-button
  // Act + Assert
  await page.keyboard.press('Space');
  await expect.poll(async () => (await playback(page)).isPlaying).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await playback(page)).isPlaying).toBe(false);
});

test('test_preview_arrow_keys_step_one_frame_and_pause', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  await openClips(1, 10_000_000);
  await hook<number>(page, 'seekAndWait', 1_000_000);
  await page.getByTestId('preview-canvas').click();
  // Act + Assert
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await playback(page)).playheadUs).toBe(frameToUs(31, 30));
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await playback(page)).playheadUs).toBe(frameToUs(30, 30));
  await expect(page.getByTestId('preview-timecode')).toContainText('00:01:00 /');
});

test('test_preview_play_to_the_end_stops_on_the_last_frame', { tag: '@media' }, async () => {
  // Arrange: 2 s of timeline
  const page = launched.page;
  await openClips(1, 2_000_000);
  // Act
  await page.getByTestId('preview-play').click();
  // Assert
  await expect.poll(async () => (await playback(page)).isPlaying, { timeout: 10_000 }).toBe(false);
  expect((await playback(page)).playheadUs).toBe(2_000_000);
});

test('test_preview_pool_stays_within_two_elements_per_video_track_while_crossing_cuts', { tag: '@media' }, async () => {
  // Arrange: six 1 s clips back to back on one video track => at most 2 elements (clip + preroll)
  const page = launched.page;
  await openClips(6, 1_000_000);
  // Act: play across three cuts, sampling the pool
  await page.getByTestId('preview-play').click();
  const samples: { poolElements: number; poolLive: number; maxElements: number }[] = [];
  await expect
    .poll(
      async () => {
        samples.push(await previewDebug(page));
        return (await playback(page)).playheadUs;
      },
      { timeout: 15_000, intervals: [100] },
    )
    .toBeGreaterThan(3_300_000);
  // Assert
  expect(samples.length).toBeGreaterThan(5);
  for (const s of samples) {
    expect(s.maxElements).toBe(2);
    expect(s.poolElements).toBeLessThanOrEqual(2);
    expect(s.poolLive).toBeLessThanOrEqual(2);
  }
  expect((await previewDebug(page)).playFailures).toBe(0);
});

test('test_preview_ruler_scrub_follows_the_pointer_off_the_ruler_and_ends_on_a_move_without_buttons', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  await openClips(1, 10_000_000);
  const ruler = await page.getByTestId('time-ruler').boundingBox();
  if (!ruler) throw new Error('ruler not visible');
  const y = ruler.y + ruler.height / 2;
  // Act: press at 1 s, drag down onto the tracks (off the ruler) and across to 3 s
  await page.mouse.move(ruler.x + 1 * PX_PER_SECOND, y);
  await page.mouse.down();
  await page.mouse.move(ruler.x + 2 * PX_PER_SECOND, y + 60, { steps: 4 });
  await page.mouse.move(ruler.x + 3 * PX_PER_SECOND, y + 60, { steps: 4 });
  const during = (await playback(page)).playheadUs;
  // a move that reports no buttons (the release happened where no pointerup reached the page) ends the scrub at that position
  await page.evaluate(
    ([x, yy]) => window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, buttons: 0, clientX: x, clientY: yy })),
    [ruler.x + 4 * PX_PER_SECOND, y + 60] as const,
  );
  const ended = (await playback(page)).playheadUs;
  await page.mouse.move(ruler.x + 6 * PX_PER_SECOND, y + 60, { steps: 4 });
  const after = (await playback(page)).playheadUs;
  await page.mouse.up();
  // Assert
  expect(Math.abs(during - 3_000_000)).toBeLessThan(40_000);
  expect(Math.abs(ended - 4_000_000)).toBeLessThan(40_000);
  expect(after).toBe(ended);
});
