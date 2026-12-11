// Phase 10b end to end: the renderer draws the PNGs of a text and a subtitle cue at the preset size and the main process accepts them
// (ids, PNG header size, byte limits) and burns them into a real export of a 10 s clip.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import { makeClip, makeCue, makeProject, makeTextOverlay, makeTrack } from '../../support/project-builder';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { loadCleanProject } from '../support/media-import';
import { FIXTURE, importFixtureAssets, outputFolder, recordJobEvents, recordedEvents, startExport } from '../export/export-helpers';

test.setTimeout(240_000);
let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await loadCleanProject(launched.page); // a finished export made the project dirty (lastExport)
  await closeApp(launched);
});

test('test_export_with_text_and_subtitle_cue_sends_pngs_main_accepts_and_writes_the_file', { tag: '@media' }, async () => {
  // Arrange: one 10 s clip, a text at 1-3 s and a cue at 4-6 s, burn-in on (the dialog default)
  const { page } = launched;
  const asset = (await importFixtureAssets(launched, [FIXTURE]))[0];
  if (!asset) throw new Error('fixture was not imported');
  const video = makeTrack('video', { order: 0 });
  const text = makeTrack('text', { order: 1, name: 'T1' });
  const sub = makeTrack('subtitle', { order: 2, name: 'S1' });
  const project = makeProject({
    name: 'export text e2e',
    assets: [asset],
    tracks: [video, text, sub],
    clips: [makeClip({ trackId: video.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: frameToUs(300, 30) })],
    textOverlays: [makeTextOverlay({ trackId: text.id, text: 'Tiêu đề', timelineStartUs: 1_000_000, durationUs: 2_000_000 })],
    subtitleCues: [makeCue({ trackId: sub.id, text: 'Xin chào Việt Nam', startUs: 4_000_000, endUs: 6_000_000 })],
  });
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
  await recordJobEvents(page);
  const out = join(outputFolder(), 'with-text.mp4');
  // Act
  await startExport(launched, out);
  await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 120_000 });
  // Assert: no failure came back, and the file is there with content
  expect((await recordedEvents(page)).failed).toEqual([]);
  expect(statSync(out).size).toBeGreaterThan(10_000);
});
