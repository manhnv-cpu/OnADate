// AC-030 (no text, no cues; the full version with text overlays and cues is measured again in P14): a 5 min project on 2 video tracks,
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
import { makeClip, makeProject, makeTrack } from '../support/project-builder';

const THRESHOLD_S = 150;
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
  const clips = [...Array.from({ length: 30 }, (_, k) => clip(v1.id, k * 10)), ...Array.from({ length: 10 }, (_, k) => clip(v2.id, k * 30 + 10))];
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject({ name: 'perf 5 min', assets: [asset], tracks: [v1, v2], clips }));
  const dir = outputFolder();
  // Act
  const t0 = Date.now();
  await startExport(launched, join(dir, 'perf5.mp4'));
  await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 580_000 });
  const seconds = (Date.now() - t0) / 1000;
  // Assert
  process.stdout.write(`PERF_JSON ${JSON.stringify({ test: 'export-5min-1080p30-2tracks', seconds, thresholdSeconds: THRESHOLD_S, cpu: cpus()[0]?.model, load1: loadavg()[0] })}\n`);
  test.info().annotations.push({ type: 'export-seconds', description: seconds.toFixed(1) });
  expect(seconds).toBeLessThanOrEqual(THRESHOLD_S);
});
