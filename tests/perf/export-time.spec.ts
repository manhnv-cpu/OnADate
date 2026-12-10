// AC-030 (P14 full version: 10 text overlays and 50 subtitle cues burned in on top of the video): a 5 min project on 2 video tracks,
// 1080p30, exported with the default segment rule (about 12 video segments). The clock runs from the click on "Xuất" to "Đã xuất xong".
// The number comes from the machine running this (the numbers of other machines are P14's job); it is printed as `PERF_JSON {...}`.
import { cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { dispose } from '../e2e/timeline/timeline-helpers';
import { launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { FIXTURE, importFixtureAssets, outputFolder, startExport } from '../e2e/export/export-helpers';
import { frameToUs } from '../../src/shared/time';
import { makeClip, makeCue, makeProject, makeTextOverlay, makeTrack } from '../support/project-builder';

const THRESHOLD_S = 150;
const TEXT_COUNT = 10;
const CUE_COUNT = 50;
test.setTimeout(600_000);

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => dispose(launched));

test('test_perf_export_5min_1080p30_2tracks_le_150s', async () => {
  // Arrange: V1 = 30 clips of 10 s back to back (300 s); V2 = 10 clips of 10 s, one every 30 s, laid over V1
  const { page } = launched;
  const asset = (await importFixtureAssets(launched, [FIXTURE]))[0];
  if (!asset) throw new Error('fixture was not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2' });
  const clip = (trackId: string, startSec: number) => makeClip({ trackId, assetId: asset.id, timelineStartUs: frameToUs(startSec * 30, 30), sourceOutUs: frameToUs(300, 30) });
  const t1 = makeTrack('text', { order: 2, name: 'T1' });
  const s1 = makeTrack('subtitle', { order: 3, name: 'S1' });
  // 10 texts of 6 s, one every 30 s; 50 cues of 4 s, one every 6 s (they overlap texts and the V2 clips)
  const textOverlays = Array.from({ length: TEXT_COUNT }, (_, k) => makeTextOverlay({ trackId: t1.id, timelineStartUs: frameToUs(k * 30 * 30 + 60, 30), durationUs: 6_000_000, text: `Tiêu đề ${k + 1}` }));
  const subtitleCues = Array.from({ length: CUE_COUNT }, (_, k) => makeCue({ trackId: s1.id, startUs: k * 6_000_000, endUs: k * 6_000_000 + 4_000_000, text: `Dòng phụ đề số ${k + 1}` }));
  const clips = [...Array.from({ length: 30 }, (_, k) => clip(v1.id, k * 10)), ...Array.from({ length: 10 }, (_, k) => clip(v2.id, k * 30 + 10))];
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject({ name: 'perf 5 min', assets: [asset], tracks: [v1, v2, t1, s1], clips, textOverlays, subtitleCues }));
  const loaded = await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { project: { textOverlays: unknown[]; subtitleCues: unknown[] } }).project);
  expect([loaded.textOverlays.length, loaded.subtitleCues.length], 'the texts and cues are in the measured project').toEqual([TEXT_COUNT, CUE_COUNT]);
  const dir = outputFolder();
  // Act
  const t0 = Date.now();
  await startExport(launched, join(dir, 'perf5.mp4'));
  await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 580_000 });
  const seconds = (Date.now() - t0) / 1000;
  // Assert
  process.stdout.write(`PERF_JSON ${JSON.stringify({ test: 'export-5min-1080p30-2tracks-10texts-50cues', seconds, thresholdSeconds: THRESHOLD_S, cpu: cpus()[0]?.model, load1: loadavg()[0] })}\n`);
  test.info().annotations.push({ type: 'export-seconds', description: seconds.toFixed(1) });
  expect(seconds).toBeLessThanOrEqual(THRESHOLD_S);
});
