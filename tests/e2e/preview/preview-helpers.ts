// Helpers of the preview e2e/perf specs: import real fixtures through the media bin (real proxies), compose a project from the
// imported assets, capture a preview frame and read its frame code back.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { MediaAsset, ProjectV1 } from '../../../src/shared/project/project-types';
import { makeProject } from '../../support/project-builder';
import { REPO_ROOT } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject } from '../support/media-import';
import { hook, openProject } from '../timeline/timeline-helpers';

export { hook, openProject };

export interface PreviewDebug {
  projectId: string;
  assetsWithProxy: number;
  poolElements: number;
  poolLive: number;
  maxElements: number;
  audioState: string;
  audioSources: number;
  glErrors: number;
  contextLost: boolean;
  playFailures: number;
  decoderFramesPresented: number;
  decoderFramesDropped: number;
  positionUs: number;
  renderErrors: number;
}
export const previewDebug = (page: Page): Promise<PreviewDebug> => hook<PreviewDebug>(page, 'getPreviewDebug');

/** Imports the fixtures (a blank project first) and waits until every one has a proxy the preview can load. Returns the assets by file name. */
export async function importWithProxies(launched: LaunchedApp, names: string[]): Promise<Map<string, MediaAsset>> {
  await loadBlankProject(launched, 'preview e2e');
  await importFixtures(launched, names);
  const page = launched.page;
  await expect.poll(async () => (await previewDebug(page)).assetsWithProxy, { timeout: 90_000, intervals: [250] }).toBe(names.length);
  const state = await hook<{ project: ProjectV1 }>(page, 'getProjectState');
  const byName = new Map<string, MediaAsset>();
  for (const name of names) {
    const asset = state.project.assets.find((a) => a.originalPath.endsWith(`/${name}`));
    if (!asset) throw new Error(`asset ${name} not imported`);
    byName.set(name, asset);
  }
  return byName;
}

/** Replaces the open project (same assets, so their proxies stay known) and waits for the engine to see it. */
export async function loadComposition(page: Page, build: Partial<ProjectV1>): Promise<ProjectV1> {
  const project = makeProject({ name: 'preview composition', ...build });
  await openProject(page, project);
  // the panel hands a project to a fresh engine from an effect, and the proxies arrive through the derived store: wait for both
  await expect.poll(async () => previewDebug(page).then((d) => d.projectId === project.id && d.assetsWithProxy === project.assets.length), { timeout: 10_000, intervals: [100] }).toBe(true);
  return project;
}

/** PNG data URL -> frame index, by reading the 16-block code with the same decoder the fixtures were verified with. */
export async function decodeCapturedCode(dataUrl: string, width: number, height: number): Promise<number> {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('capture is not a PNG data URL');
  const dir = mkdtempSync(join(tmpdir(), 'beto-preview-'));
  try {
    const png = join(dir, 'frame.png');
    writeFileSync(png, Buffer.from(dataUrl.slice(prefix.length), 'base64'));
    const gray = execFileSync(resolve(REPO_ROOT, 'vendor/ffmpeg/bin/ffmpeg'), ['-v', 'error', '-i', png, '-vf', `scale=${width}:${height}:flags=bilinear,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: width * height * 2 });
    const modulePath = pathToFileURL(resolve(REPO_ROOT, 'scripts/fixtures/frame-code.mjs')).href;
    const { decodeFrameCode } = (await import(modulePath)) as { decodeFrameCode(gray: Uint8Array, w: number, h: number): number };
    return decodeFrameCode(gray, width, height);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const capture = (page: Page, tUs: number, width = 1920, height = 1080): Promise<string> => hook<string>(page, 'capturePreviewFrame', tUs, width, height);
