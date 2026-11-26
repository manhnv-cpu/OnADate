// Helpers of the media e2e specs: import a fixture through the real media bin and read its derived files back.
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeProject } from '../../support/project-builder';
import { REPO_ROOT, stubDialog } from './launch-app';
import type { LaunchedApp } from './launch-app';

export const fixturePath = (name: string): string => resolve(REPO_ROOT, 'tests/fixtures/media/generated', name);

/** Launches into a fresh project (the media bin needs one). */
export async function loadBlankProject(launched: LaunchedApp, name: string): Promise<void> {
  await launched.page.waitForFunction(() => typeof window.__betoTest?.loadProject === 'function');
  await launched.page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject({ name }));
}
/** Importing makes the project dirty and P03's close guard would wait for a click: reload a clean project before closing. */
export async function loadCleanProject(page: Page): Promise<void> {
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject()).catch(() => undefined);
}

export async function importFixtures(launched: LaunchedApp, names: string[]): Promise<void> {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: names.map(fixturePath) });
  await launched.page.getByTestId('media-bin-import').click();
}

/** media:getDerived for the first asset of the open project. */
export const derivedFor = (page: Page) =>
  page.evaluate(async () => {
    const state = window.__betoTest?.getProjectState?.() as { project: { assets: { id: string; fingerprint: { sizeBytes: number; headTailSha256: string } }[] } };
    const asset = state.project.assets[0];
    if (!asset) return null;
    const bytes = new TextEncoder().encode(`${asset.fingerprint.sizeBytes}:${asset.fingerprint.headTailSha256}`);
    const key = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
    return window.api.invoke('media:getDerived', { assetId: asset.id, fingerprintKey: key });
  });

/** Waits for the proxy of the first imported asset and returns its path. */
export async function waitForProxy(page: Page): Promise<string> {
  await expect.poll(async () => (await derivedFor(page))?.ok === true, { timeout: 30_000 }).toBe(true);
  const derived = await derivedFor(page);
  const proxyPath = derived?.ok ? derived.data.proxyPath : undefined;
  expect(proxyPath).toBeTruthy();
  return proxyPath ?? '';
}
