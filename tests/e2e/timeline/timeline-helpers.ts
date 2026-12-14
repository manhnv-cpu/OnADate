// Shared by the timeline e2e specs: a small 30 fps project, load it through the timeline hook, read state, drag with the mouse.
import { rmSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import type { Clip, MediaAsset, ProjectV1, Track } from '../../../src/shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';
import type { LaunchedApp } from '../support/launch-app';

export const PX_PER_SECOND = 50; // default zoom
export const HEADER_PX = 160;

export interface Scene {
  project: ProjectV1;
  asset: MediaAsset;
  v1: Track;
  v2: Track;
  clipA: Clip;
  clipB: Clip;
}

/** V1 holds A (0..4 s) and B (10..14 s) with a gap; V2 is empty; asset is 10 s. */
export function makeScene(): Scene {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2' });
  const a1 = makeTrack('audio', { order: 2, name: 'A1' });
  const clipA = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const clipB = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 10_000_000, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const project = makeProject({ assets: [asset], tracks: [v1, v2, a1], clips: [clipA, clipB] });
  return { project, asset, v1, v2, clipA, clipB };
}

export async function openProject(page: Page, project: ProjectV1): Promise<void> {
  await page.waitForFunction(() => typeof window.__betoTest?.timelineLoadProject === 'function');
  await page.evaluate((p) => window.__betoTest?.timelineLoadProject?.(p), project);
}

export const hook = <T>(page: Page, name: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([n, a]) => window.__betoTest?.[n as string]?.(...(a as unknown[])), [name, args] as const) as Promise<T>;

export const currentProject = async (page: Page): Promise<ProjectV1> => {
  const state = await hook<{ project: ProjectV1 | null }>(page, 'getProjectState');
  if (!state.project) throw new Error('no project open');
  return state.project;
};
export const clipsOn = (p: ProjectV1, trackId: string): Clip[] => p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs);
export const itemLocator = (page: Page, id: string): Locator => page.locator(`[data-testid="timeline-item"][data-item-id="${id}"]`);

/** Waits until the element stops moving: its box is the same on two reads 60 ms apart (layout and fonts settled). */
export async function stableBox(item: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let last = await item.boundingBox();
  for (let i = 0; i < 40; i++) {
    await item.page().waitForTimeout(60);
    const now = await item.boundingBox();
    if (last && now && last.x === now.x && last.y === now.y && last.width === now.width && last.height === now.height) return now;
    last = now;
  }
  throw new Error('item never stopped moving');
}

/** Mouse drag from the middle of `item` by `dxPx` (and `dyPx`), in steps so pointermove fires like a real drag. */
export async function dragBy(page: Page, item: Locator, dxPx: number, dyPx = 0): Promise<void> {
  const box = await stableBox(item);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  // A mouse press outside the viewport hits nothing, and the drag would pass silently: fail loudly instead.
  const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  if (x < 0 || y < 0 || x >= view.width || y >= view.height) {
    throw new Error(`dragBy: start point (${Math.round(x)}, ${Math.round(y)}) is outside the ${view.width}x${view.height} window; scroll the item into view or place it nearer`);
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dxPx / 2, y + dyPx / 2, { steps: 6 });
  await page.mouse.move(x + dxPx, y + dyPx, { steps: 6 });
  await page.mouse.up();
}

/** Click on the ruler at `seconds` on the timeline: moves the playhead there (snapped to a frame). */
export async function seekRulerTo(page: Page, seconds: number, pxPerSecond = PX_PER_SECOND): Promise<void> {
  const box = await page.getByTestId('time-ruler').boundingBox();
  if (!box) throw new Error('ruler not visible');
  await page.mouse.click(box.x + seconds * pxPerSecond, box.y + box.height / 2);
}

/** The project is usually dirty at the end of a test and the close guard would wait for a click: kill the process instead. */
export async function dispose(launched: LaunchedApp): Promise<void> {
  try {
    launched.app.process().kill('SIGKILL');
    await launched.app.waitForEvent('close', { timeout: 10_000 });
  } catch {
    // already gone
  } finally {
    rmSync(launched.userDataDir, { recursive: true, force: true });
    rmSync(launched.cacheDir, { recursive: true, force: true });
  }
}
