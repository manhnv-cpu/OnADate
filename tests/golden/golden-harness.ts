// Golden harness (NFR-004): the preview frame the user sees vs the frame the export writes, compared with SSIM.
// import (real media bin) -> load project -> capture preview frames at the preset size -> export through the dialog -> extract the same frames -> SSIM.
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import type { MediaAsset, ExportPresetId, ProjectV1 } from '../../src/shared/project/project-types';
import { EXPORT_PRESETS } from '../../src/shared/export-presets';
import { timelineDurationUs } from '../../src/shared/project/timeline-index';
import { usToFrame } from '../../src/shared/time';
import { callMainHook, closeApp, launchApp, REPO_ROOT } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { loadCleanProject } from '../e2e/support/media-import';
import { startExport } from '../e2e/export/export-helpers';
import { waitForExportOutcome } from '../e2e/integration/integration-helpers';
import { capture, importWithProxies, loadComposition } from '../e2e/preview/preview-helpers';
import { disposeApp } from '../e2e/project/project-helpers';
import { evenSampleTimesUs, extractFrame, probeDurationUs, ssimOf } from './golden-frames';

export const DEFAULT_MIN_SSIM = 0.95;
export const DEFAULT_SAMPLE_COUNT = 20;
const EXPORT_TIMEOUT_MS = 150_000;
const CLOSE_TIMEOUT_MS = 20_000;

export interface GoldenCase {
  name: string;
  fixtures: string[];
  build: (assets: Map<string, MediaAsset>) => Partial<ProjectV1>;
  presetId: ExportPresetId;
  sampleTimesUs?: number[];
  burnSubtitles?: boolean;
  minSsim?: number;
  keepArtifacts?: boolean;
}
export interface GoldenResult {
  ssims: { tUs: number; ssim: number }[];
  min: number;
  exportDurationUs: number;
  artifactsDir: string | null;
}

/** File names of one sample's picture pair inside an artifacts directory. */
export function goldenArtifactPaths(dir: string, tUs: number, fps: 30 | 60): { preview: string; export: string } {
  const frame = String(usToFrame(tUs, fps)).padStart(5, '0');
  return { preview: join(dir, `frame-${frame}-preview.png`), export: join(dir, `frame-${frame}-export.png`) };
}

// Outside Playwright's outputDir (`test-results/`, emptied at the start of every run) so the pictures of a failing case survive the next run.
const GOLDEN_ARTIFACTS_DIR = 'golden-artifacts';
const caseDir = (name: string): string => join(REPO_ROOT, GOLDEN_ARTIFACTS_DIR, name.replace(/[^a-zA-Z0-9._-]/g, '_'));

/** Opens the export dialog, picks the preset and the subtitle choice like a user, starts, and waits for the file (typed error code on failure). */
async function exportThroughDialog(launched: LaunchedApp, c: GoldenCase, filePath: string): Promise<void> {
  const { page } = launched;
  const { width, height } = EXPORT_PRESETS[c.presetId];
  await page.getByRole('button', { name: 'Xuất video' }).click();
  await page.getByRole('radio', { name: new RegExp(`${width}x${height}`) }).check();
  await page.getByRole('checkbox', { name: 'Ghi phụ đề vào video' }).setChecked(c.burnSubtitles ?? true);
  await startExport(launched, filePath);
  await waitForExportOutcome(page, EXPORT_TIMEOUT_MS);
}

const withTimeout = async <T>(work: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => void (timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms} ms`)), ms)))]);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Ends the app. A clean run closes it gracefully. A failed run (or a graceful close that hangs, e.g. on the "export is running" guard)
 * is killed, and any ffmpeg it still ran is killed too: SIGKILL of the main process does not stop its children.
 */
async function shutDown(launched: LaunchedApp | null, failed: boolean): Promise<void> {
  if (!launched) return;
  const pids = await (callMainHook(launched.app, 'jobPids') as Promise<number[]>).catch(() => [] as number[]);
  if (!failed) {
    try {
      await loadCleanProject(launched.page);
      await withTimeout(closeApp(launched), CLOSE_TIMEOUT_MS, 'closing the app');
      return;
    } catch (err) {
      process.stderr.write(`golden: graceful close failed, killing the app: ${String(err)}\n`);
    }
  }
  await disposeApp(launched);
  if (pids.length > 0) process.stderr.write(`golden: killing ffmpeg still running at shutdown: ${pids.join(' ')}\n`);
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already exited
    }
  }
}

/** Runs one golden case end to end and returns the SSIM of every sample. Always closes the app and removes its temp files (in that order). */
export async function runGoldenCase(c: GoldenCase): Promise<GoldenResult> {
  const workDir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-golden-')));
  let launched: LaunchedApp | null = null;
  let failed = false;
  try {
    launched = await launchApp();
    const { page } = launched;
    const { width, height } = EXPORT_PRESETS[c.presetId];
    const assets = await importWithProxies(launched, c.fixtures);
    const project = await loadComposition(page, c.build(assets));
    const fps = project.settings.fps;
    const times = c.sampleTimesUs ?? evenSampleTimesUs(timelineDurationUs(project), DEFAULT_SAMPLE_COUNT, fps);
    expect(times.length).toBeGreaterThan(0);
    const samples = times.map((tUs) => ({ tUs, preview: join(workDir, `preview-${tUs}.png`), export: join(workDir, `export-${tUs}.png`) }));
    for (const sample of samples) {
      const url = await capture(page, sample.tUs, width, height);
      writeFileSync(sample.preview, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    const exportPath = join(workDir, `${c.name.replace(/[^a-zA-Z0-9._-]/g, '_')}.mp4`);
    await exportThroughDialog(launched, c, exportPath);
    const ssims: GoldenResult['ssims'] = [];
    for (const sample of samples) {
      await extractFrame(exportPath, sample.tUs, fps, sample.export);
      ssims.push({ tUs: sample.tUs, ssim: await ssimOf(sample.preview, sample.export) });
    }
    const minSsim = c.minSsim ?? DEFAULT_MIN_SSIM;
    const kept = samples.filter((_, i) => c.keepArtifacts === true || (ssims[i]?.ssim ?? 0) < minSsim);
    let artifactsDir: string | null = null;
    if (kept.length > 0) {
      artifactsDir = caseDir(c.name);
      rmSync(artifactsDir, { recursive: true, force: true });
      mkdirSync(artifactsDir, { recursive: true });
      for (const sample of kept) {
        const to = goldenArtifactPaths(artifactsDir, sample.tUs, fps);
        copyFileSync(sample.preview, to.preview);
        copyFileSync(sample.export, to.export);
      }
    }
    return { ssims, min: Math.min(...ssims.map((s) => s.ssim)), exportDurationUs: await probeDurationUs(exportPath), artifactsDir };
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    await shutDown(launched, failed);
    rmSync(workDir, { recursive: true, force: true });
  }
}
