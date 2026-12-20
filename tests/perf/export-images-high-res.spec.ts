// T-111 NF1 / FR-005 AC 6 (A5-6): 11 still pictures of 4000x3000 (JPEG), 1.406 s each, back to back on a 9:16 project, exported at
// `vertical1080` through the real app. Every ffmpeg of the job is sampled every 250 ms with `ps -o rss=` on the pids of the `jobPids` hook
// (pattern: export-100-clips.spec.ts). Judged: the largest RSS any one ffmpeg reached stays <= 2 GB (PROJECT_STATUS Q-S2) and the export
// takes <= 1x the timeline length (15.466 s).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { dispose } from '../e2e/timeline/timeline-helpers';
import { callMainHook, launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { getProject, outputFolder, startExport } from '../e2e/export/export-helpers';
import { importFixtures, loadBlankProject } from '../e2e/support/media-import';
import { makeClip, makeProject, makeTrack } from '../support/project-builder';

const RSS_LIMIT_KB = 2 * 1024 * 1024;
const CLIP_US = 1_406_000;
const CLIPS = 11;
const TIMELINE_S = (CLIPS * CLIP_US) / 1_000_000;
test.setTimeout(300_000);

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

test('test_perf_imageExport_time_at_most_1x_timeline_rss_at_most_2GB', async () => {
  // Arrange: import the picture through the media bin (that is what grants it); an image gets no derived job to wait for
  const { page } = launched;
  await loadBlankProject(launched, 'perf images');
  await importFixtures(launched, ['img-landscape-4000x3000.jpg']);
  await expect(page.getByTestId('media-asset')).toHaveCount(1, { timeout: 30_000 });
  const asset = (await getProject(page)).assets[0];
  if (asset?.kind !== 'image') throw new Error('the picture was not imported as an image');
  const track = makeTrack('video');
  const clips = Array.from({ length: CLIPS }, (_, k) => makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: k * CLIP_US, sourceInUs: 0, sourceOutUs: CLIP_US }));
  const settings = { aspect: '9:16' as const, width: 1080, height: 1920, fps: 30 as const, sampleRate: 48000 as const };
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject({ name: 'perf images', settings, assets: [asset], tracks: [track], clips }));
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
  await startExport(launched, join(dir, 'perf-images.mp4'));
  try {
    await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 240_000 });
  } finally {
    sampling = false;
    await sampler;
  }
  const seconds = (Date.now() - t0) / 1000;
  // Assert
  process.stdout.write(`PERF_JSON ${JSON.stringify({ test: 'export-images-high-res', seconds, timelineSeconds: TIMELINE_S, peakRssMB: Math.round(peakKb / 1024), samples })}\n`);
  expect(samples).toBeGreaterThan(0);
  expect(peakKb).toBeLessThanOrEqual(RSS_LIMIT_KB);
  expect(seconds).toBeLessThanOrEqual(TIMELINE_S);
});
