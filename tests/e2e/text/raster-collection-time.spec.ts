// R-007 / AC-020 cost of burning subtitles in: drawing the PNG of every cue of a long subtitle file at 1080p, in the real renderer.
import { expect, test } from '@playwright/test';
import { makeCue, makeProject, makeTrack } from '../../support/project-builder';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

const THRESHOLD_MS = 5_000; // 98 pictures; one per cue, drawn one at a time
const CUES = 98;

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await launched.page.waitForFunction(() => typeof window.__betoTest?.collectExportRasters === 'function', undefined, { timeout: 15_000 });
});
test.afterEach(async () => {
  await closeApp(launched);
});

test('test_export_raster_collection_98_cues_1080p_finishes_under_5_s', async () => {
  // Arrange: 98 cues with different Vietnamese text (no two pictures alike), each two seconds long
  const sub = makeTrack('subtitle', { order: 0, name: 'S1' });
  const cues = Array.from({ length: CUES }, (_, i) => makeCue({ trackId: sub.id, text: `Dòng phụ đề số ${i + 1}: Xin chào các bạn, hôm nay trời đẹp`, startUs: i * 2_000_000, endUs: i * 2_000_000 + 1_800_000 }));
  const project = makeProject({ name: 'raster time', tracks: [sub], subtitleCues: cues });
  // Act
  const result = (await launched.page.evaluate((args) => window.__betoTest?.collectExportRasters?.(args.project, '1080p', true), { project })) as { count: number; bytes: number; ms: number };
  const summary = `${result.count} PNGs, ${result.bytes} bytes, ${Math.round(result.ms)} ms (limit ${THRESHOLD_MS} ms)`;
  test.info().annotations.push({ type: 'raster-collection', description: summary });
  process.stdout.write(`raster collection: ${summary}\n`);
  // Assert
  expect(result.count).toBe(CUES);
  expect(result.ms).toBeLessThan(THRESHOLD_MS);
});
