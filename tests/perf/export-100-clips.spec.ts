// S10 (phase-08-segment-export.md): 100 clips of 3 s (the 10 s coded fixture at -ss 0 / 3 / 6 s) = 300 s on one track. Every ffmpeg of the
// job is sampled every 250 ms with `ps -o rss=` on the pids of the `jobPids` hook. Judged: the largest RSS any one ffmpeg reached stays
// <= 2 GB, and the export takes <= 1x the timeline length (300 s). The 200-clip case waits for P14.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { dispose } from '../e2e/timeline/timeline-helpers';
import { callMainHook, launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { FIXTURE, importFixtureAssets, outputFolder, startExport } from '../e2e/export/export-helpers';
import { frameToUs } from '../../src/shared/time';
import { makeClip, makeProject, makeTrack } from '../support/project-builder';

const RSS_LIMIT_KB = 2 * 1024 * 1024;
const TIMELINE_S = 300;
test.setTimeout(900_000);

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => dispose(launched));

const rssKb = (pid: number): number => {
  try {
    return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) || 0;
  } catch {
    return 0; // the process ended between the hook and ps
  }
};

test('test_perf_export_100clips_peak_ffmpeg_rss_le_2GB_time_le_1x_timeline', async () => {
  // Arrange
  const { page } = launched;
  const asset = (await importFixtureAssets(launched, [FIXTURE]))[0];
  if (!asset) throw new Error('fixture was not imported');
  const track = makeTrack('video');
  const clips = Array.from({ length: 100 }, (_, k) =>
    makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: frameToUs(k * 90, 30), sourceInUs: frameToUs((k % 3) * 90, 30), sourceOutUs: frameToUs(((k % 3) + 1) * 90, 30) }),
  );
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject({ name: 'perf 100 clips', assets: [asset], tracks: [track], clips }));
  const dir = outputFolder();
  let sampling = true;
  let peakKb = 0;
  let samples = 0;
  const sampler = (async () => {
    while (sampling) {
      for (const pid of ((await callMainHook(launched.app, 'jobPids')) as number[]) ?? []) {
        peakKb = Math.max(peakKb, rssKb(pid));
        samples += 1;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  })();
  // Act
  const t0 = Date.now();
  await startExport(launched, join(dir, 'perf100.mp4'));
  try {
    await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 880_000 });
  } finally {
    sampling = false;
    await sampler;
  }
  const seconds = (Date.now() - t0) / 1000;
  // Assert
  process.stdout.write(`PERF_JSON ${JSON.stringify({ test: 'export-100-clips', seconds, timelineSeconds: TIMELINE_S, peakRssMB: Math.round(peakKb / 1024), samples })}\n`);
  expect(samples).toBeGreaterThan(0);
  expect(peakKb).toBeLessThanOrEqual(RSS_LIMIT_KB);
  expect(seconds).toBeLessThanOrEqual(TIMELINE_S);
});
