// AC-010 across phases (import P04 + timeline P05 + project P03): a video clip dropped on V1 shows thumbnails and an audio clip dropped on
// A1 shows a waveform (the timeline draws a waveform only on audio tracks, and a bin asset only fits a track of its own kind), and after
// save + restart both come back from the cache without any ffmpeg run for derived files.
// (The "<= 5 s" timing of AC-010 is measured by tests/perf/media-derived.spec.ts, not here.)
import { mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { callMainHook, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures } from '../support/media-import';
import { dropAssetOnTrack } from './integration-helpers';
import { createViaUi, disposeApp, getProject, relaunch, saveViaToolbar, startDialog } from '../project/project-helpers';

const VIDEO = 'coded-1080p30-h264-10s.mp4';
const AUDIO = 'sine-1khz-10s.wav';
let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

/** Polls (<= 30 s) until a thumbnail tile has a background image and a waveform canvas has a painted pixel. */
async function expectThumbnailsAndWaveform(page: Page): Promise<void> {
  await expect
    .poll(() => page.locator('.timeline-thumb').first().evaluate((el) => getComputedStyle(el).backgroundImage).catch(() => 'none'), { timeout: 30_000, intervals: [250] })
    .toContain('url(');
  await expect
    .poll(
      () =>
        page
          .locator('.timeline-wave')
          .first()
          .evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
            return data ? data.some((value, i) => i % 4 === 3 && value > 0) : false;
          })
          .catch(() => false),
      { timeout: 30_000, intervals: [250] },
    )
    .toBe(true);
}

/** ffmpeg runs of the main process that are NOT the paused-frame decode of phase 09a (that one spawns its own ffmpeg, owner 2026-11-26). */
const derivedSpawns = async (l: LaunchedApp): Promise<number> => Number(await callMainHook(l.app, 'spawnCount')) - Number(await callMainHook(l.app, 'stillFrameCount'));

test('test_timeline_imported_clip_shows_thumbnails_and_waveform_then_reopen_spawns_no_ffmpeg', { tag: '@media' }, async () => {
  // Arrange: a new project from the start screen (default tracks), the clip imported through the media bin
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  await expect(startDialog(launched.page)).toBeVisible();
  await createViaUi(launched.page, { name: 'AC-010', aspect: '16:9', fps: 30 });
  await importFixtures(launched, [VIDEO, AUDIO]);
  await expect(launched.page.getByTestId('media-asset')).toHaveCount(2, { timeout: 30_000 });
  await expect(launched.page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 });
  const project = await getProject(launched.page);
  const video = project?.assets.find((a) => a.originalPath === fixturePath(VIDEO));
  const audio = project?.assets.find((a) => a.originalPath === fixturePath(AUDIO));
  const byOrder = (kind: 'video' | 'audio') => project?.tracks.filter((t) => t.kind === kind).sort((a, b) => a.order - b.order)[0];
  const [v1, a1] = [byOrder('video'), byOrder('audio')];
  if (!video || !audio || !v1 || !a1) throw new Error('assets or V1/A1 missing after import');
  // Act 1: video on V1, audio on A1
  await dropAssetOnTrack(launched.page, video.id, v1.id);
  await dropAssetOnTrack(launched.page, audio.id, a1.id);
  // Assert 1: both clips are placed and show their pictures
  await expect.poll(async () => (await getProject(launched.page))?.clips.map((c) => c.trackId).sort()).toEqual([v1.id, a1.id].sort());
  await expectThumbnailsAndWaveform(launched.page);
  // Act 2: save, restart on the same cache, open from the recent list; count ffmpeg runs from the start of the new process
  await saveViaToolbar(launched, join(work, 'ac010.beto.json'));
  await launched.app.close();
  launched = await relaunch(launched);
  const before = await derivedSpawns(launched);
  await startDialog(launched.page).getByRole('button', { name: /AC-010/ }).first().click();
  // Assert 2: the pictures are back, and nothing was decoded again for them
  await expectThumbnailsAndWaveform(launched.page);
  // nothing may still be running (derived jobs, stills) when the counter is read: wait for the bin and main to be idle, not for a fixed time
  await expect(launched.page.locator('.media-bin-job')).toHaveCount(0);
  await expect.poll(() => callMainHook(launched.app, 'jobPids'), { timeout: 10_000, intervals: [100] }).toEqual([]);
  expect((await derivedSpawns(launched)) - before).toBe(0);
});
