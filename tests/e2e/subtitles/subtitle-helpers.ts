// Helpers of the text and subtitle e2e specs: a project with a text and a subtitle track, a preview frame read back as "ink" (bright pixels
// on the black background of a project without video), the toolbar steps and the notice.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ProjectV1, SubtitleCue, TextOverlay, Track } from '../../../src/shared/project/project-types';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../support/project-builder';
import { REPO_ROOT, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { loadComposition } from '../preview/preview-helpers';

export const SRT_FIXTURE = (name: string): string => resolve(REPO_ROOT, 'tests/fixtures/srt', name);

export interface Ink {
  /** Bright pixels in the lower fifth of the frame (where the subtitle sits). */
  count: number;
  minX: number;
  maxX: number;
}

/** A 16:9 project with T1 (text) and S1 (subtitle, default look) and whatever the test adds. */
export function textProject(over: { cues?: (id: string) => SubtitleCue[]; texts?: (id: string) => TextOverlay[] } = {}): { project: ProjectV1; text: Track; sub: Track } {
  const text = makeTrack('text', { order: 0, name: 'T1' });
  const sub = makeTrack('subtitle', { order: 1, name: 'S1', subtitleStyle: { fontId: 'be-vietnam-pro', sizeRel: 0.05, color: '#FFFFFFFF', background: '#00000099', align: 'center', bold: false, outlinePx: 0 } });
  const project = makeProject({ name: 'text e2e', tracks: [text, sub], subtitleCues: over.cues?.(sub.id) ?? [], textOverlays: over.texts?.(text.id) ?? [] });
  return { project, text, sub };
}
export const cue = (trackId: string, text: string, startS: number, endS: number): SubtitleCue => makeCue({ trackId, text, startUs: startS * 1_000_000, endUs: endS * 1_000_000 });
export const overlay = (trackId: string, text: string, startS: number, durS: number, over: Partial<TextOverlay> = {}): TextOverlay => makeTextOverlay({ trackId, text, timelineStartUs: startS * 1_000_000, durationUs: durS * 1_000_000, ...over });

/** Opens the project and waits until the preview engine has it. */
export async function openTextProject(page: Page, project: ProjectV1): Promise<void> {
  await loadComposition(page, project);
}

/** Bright pixels of a PNG (a data URL), counted in the lower fifth: the picture has no video, so anything bright is text. */
export function inkOf(page: Page, dataUrl: string): Promise<Ink> {
  return page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(img, 0, 0);
    const top = Math.floor(canvas.height * 0.8);
    const { data } = ctx.getImageData(0, top, canvas.width, canvas.height - top);
    let count = 0;
    let minX = canvas.width;
    let maxX = -1;
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 128) {
        const x = (i / 4) % canvas.width;
        count += 1;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
    }
    return { count, minX, maxX };
  }, dataUrl);
}

/** A preview frame at `tUs` through the capture path (export-size drawing of the same overlays), as ink. */
export async function captureInk(page: Page, tUs: number): Promise<Ink> {
  const url = await page.evaluate((us) => window.__betoTest?.capturePreviewFrame?.(us, 1280, 720), tUs);
  return inkOf(page, url as string);
}

/** The preview canvas as the user sees it at `tUs` (on-screen draw), as ink. */
export async function screenInk(page: Page, tUs: number): Promise<Ink> {
  await page.evaluate((us) => window.__betoTest?.seekAndWait?.(us), tUs);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))); // let the compositor present the frame
  const png = await page.getByTestId('preview-canvas').screenshot();
  return inkOf(page, `data:image/png;base64,${png.toString('base64')}`);
}

/** A real folder under the real tmp path (the dialog grants compare canonical paths). */
export function tmpFolder(): string {
  const dir = join(realpathSync(tmpdir()), 'beto-e2e-srt');
  mkdirSync(dir, { recursive: true });
  return mkdtempSync(join(dir, 'run-'));
}
export function writeFile(dir: string, name: string, content: string | Uint8Array): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

/** Clicks "Nhập SRT" with the open dialog answering `path`. */
export async function importSrt(launched: LaunchedApp, path: string): Promise<void> {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [path] });
  await launched.page.getByRole('button', { name: 'Nhập SRT' }).click();
}
export async function exportSrt(launched: LaunchedApp, path: string): Promise<void> {
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: path });
  await launched.page.getByRole('button', { name: 'Xuất SRT' }).click();
}

export const notice = (page: Page) => page.getByTestId('subtitle-notice');
export const projectCues = (page: Page): Promise<SubtitleCue[]> => page.evaluate(() => (window.__betoTest?.getProject?.() as { subtitleCues: SubtitleCue[] }).subtitleCues);
export async function expectNoticeKey(page: Page, key: string): Promise<void> {
  await expect(notice(page)).toHaveAttribute('data-key', key);
}
