// Cross-phase flow (import P04 + timeline P05 + export P08): import a clip through the media bin, drop it on V1, export it through the
// dialog at 1080p, and check the file with ffprobe: H.264 1920x1080 at 30 fps, an AAC track, 10 s long, and that it decodes to the end.
import { execFileSync, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO_ROOT, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures } from '../support/media-import';
import { outputFolder, startExport } from '../export/export-helpers';
import { createViaUi, disposeApp, getProject, startDialog } from '../project/project-helpers';
import { dropAssetOnTrack, waitForExportOutcome } from './integration-helpers';

const VIDEO = 'coded-1080p30-h264-10s.mp4';
const FRAME_US = 33_334;
const bin = (name: 'ffmpeg' | 'ffprobe'): string => resolve(REPO_ROOT, 'vendor/ffmpeg/bin', name);

interface Probed {
  streams: { codec_type: string; codec_name: string; width?: number; height?: number; r_frame_rate?: string }[];
  format: { duration: string };
}

let launched: LaunchedApp;
let outDir = '';
test.setTimeout(180_000);
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => {
  await disposeApp(launched);
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

test('test_flow_import_drop_on_timeline_export_1080p_playable_mp4', { tag: '@media' }, async () => {
  // Arrange: new 16:9 30 fps project, the clip imported through the media bin (this grants the read the export needs)
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  await createViaUi(page, { name: 'Luồng import-xuất', aspect: '16:9', fps: 30 });
  await importFixtures(launched, [VIDEO]);
  await expect(page.getByTestId('media-asset')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 });
  const imported = await getProject(page);
  const asset = imported?.assets.find((a) => a.originalPath === fixturePath(VIDEO));
  const v1 = imported?.tracks.filter((t) => t.kind === 'video').sort((a, b) => a.order - b.order)[0];
  if (!asset || !v1) throw new Error('asset or V1 missing after import');
  await dropAssetOnTrack(page, asset.id, v1.id);
  await expect.poll(async () => (await getProject(page))?.clips.map((c) => [c.trackId, c.timelineStartUs])).toEqual([[v1.id, 0]]);
  // Act: export at the default preset (Full HD) through the dialog
  outDir = outputFolder();
  const file = join(outDir, 'flow.mp4');
  await startExport(launched, file);
  await waitForExportOutcome(page, 150_000);
  // Assert: the container says h264 1920x1080 30 fps + aac, 10 s +- 1 frame
  const probed = JSON.parse(execFileSync(bin('ffprobe'), ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate:format=duration', '-of', 'json', file]).toString()) as Probed;
  const video = probed.streams.find((s) => s.codec_type === 'video');
  const audio = probed.streams.find((s) => s.codec_type === 'audio');
  expect(video).toMatchObject({ codec_name: 'h264', width: 1920, height: 1080, r_frame_rate: '30/1' });
  expect(audio?.codec_name).toBe('aac');
  expect(Math.abs(Number(probed.format.duration) * 1_000_000 - 10_000_000)).toBeLessThanOrEqual(FRAME_US);
  // Assert: it plays to the end. ffmpeg reports damaged packets on STDERR and still exits 0, so both the status and stderr are checked.
  const decoded = spawnSync(bin('ffmpeg'), ['-v', 'error', '-nostdin', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
  expect(decoded.status).toBe(0);
  expect(decoded.stderr.trim()).toBe('');
});
