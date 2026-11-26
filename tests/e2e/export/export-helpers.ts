// Helpers of the export e2e specs: a 60 s project built from the imported coded fixture (6 clips of 10 s = 3 video segments with the
// default rule), the dialog steps, and the main-process hooks (power blocks, temp entries, ffmpeg pids).
import { mkdirSync, mkdtempSync, readdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { callMainHook, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, waitForProxy } from '../support/media-import';

export const FIXTURE = 'coded-1080p30-h264-10s.mp4';

/** Imports fixtures through the real media bin (that is what grants their paths) and waits until no derived-file ffmpeg is running. */
export async function importFixtureAssets(launched: LaunchedApp, names: string[], timeoutMs = 60_000): Promise<MediaAsset[]> {
  const { page } = launched;
  await loadBlankProject(launched, 'export e2e');
  await importFixtures(launched, names);
  await expect(page.getByTestId('media-asset')).toHaveCount(names.length, { timeout: 30_000 });
  await waitForProxy(page);
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: timeoutMs });
  return (await getProject(page)).assets;
}

/** Imports the fixture, then loads a 60 s project that uses it 6 times (6 clips of 10 s: 3 video segments with the default rule). */
export async function openSixtySecondProject(launched: LaunchedApp): Promise<ProjectV1> {
  const imported = (await importFixtureAssets(launched, [FIXTURE]))[0];
  if (!imported) throw new Error('fixture was not imported');
  const track = makeTrack('video');
  const clips = Array.from({ length: 6 }, (_, k) => makeClip({ trackId: track.id, assetId: imported.id, timelineStartUs: frameToUs(k * 300, 30), sourceOutUs: frameToUs(300, 30) }));
  const project = makeProject({ name: 'export e2e', assets: [imported], tracks: [track], clips });
  await launched.page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
  return project;
}

export const getProject = (page: Page): Promise<ProjectV1> =>
  page.evaluate(() => (window.__betoTest?.getProjectState?.() as { project: ProjectV1 }).project);

/** A fresh, real output folder (under the real tmp path, so the write grant and the identity checks see the same name). */
export function outputFolder(): string {
  const dir = join(realpathSync(tmpdir()), 'beto-e2e-export');
  mkdirSync(dir, { recursive: true });
  return mkdtempSync(join(dir, 'out-'));
}
export const entriesOf = (dir: string): string[] => readdirSync(dir).sort();

/** Opens the dialog from the toolbar, stubs the save dialog with `filePath`, and clicks "Xuất". */
export async function startExport(launched: LaunchedApp, filePath: string): Promise<void> {
  const { page } = launched;
  if (!(await page.getByTestId('export-dialog').isVisible())) await page.getByRole('button', { name: 'Xuất video' }).click();
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath });
  await page.getByTestId('export-start').click();
}

export const percentNow = (page: Page): Promise<number> => page.getByTestId('export-progress').getByRole('progressbar').evaluate((el) => Number((el as HTMLProgressElement).value));
export const waitForPercent = (page: Page, atLeast: number): Promise<void> => expect.poll(() => percentNow(page).catch(() => 0), { timeout: 120_000, intervals: [100] }).toBeGreaterThanOrEqual(atLeast);

export const powerBlocks = async (l: LaunchedApp): Promise<number> => Number(await callMainHook(l.app, 'exportPowerBlocks'));
export const tmpEntries = async (l: LaunchedApp): Promise<string[]> => (await callMainHook(l.app, 'exportTmpEntries')) as string[];
export const ffmpegPids = async (l: LaunchedApp): Promise<number[]> => (await callMainHook(l.app, 'jobPids')) as number[];

/** Collects every job:progress / job:failed payload the renderer receives, with the time it arrived. */
export async function recordJobEvents(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = { progress: [] as { t: number; ratio: number; kind: string }[], failed: [] as unknown[] };
    Object.assign(window, { __exportEvents: store });
    window.api.on('job:progress', (p) => void store.progress.push({ t: performance.now(), ratio: p.ratio, kind: p.kind }));
    window.api.on('job:failed', (p) => void store.failed.push(p));
  });
}
export const recordedEvents = (page: Page) =>
  page.evaluate(() => (window as unknown as { __exportEvents: { progress: { t: number; ratio: number; kind: string }[]; failed: { jobId: string; kind: string; error: Record<string, unknown> }[] } }).__exportEvents);
