// Shared by the project e2e specs: restart with the same userData, create/save through the real UI, read hooks.
import { existsSync, rmSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import type { ProjectAspect } from '../../../src/shared/project/project-aspects';
import type { ProjectV1 } from '../../../src/shared/project/project-types';

/** Starts the app again on the SAME userData/cache folders (launchApp makes its own throwaway ones; they are removed here). */
export async function relaunch(prev: LaunchedApp): Promise<LaunchedApp> {
  const next = await launchApp({ env: { BETO_USER_DATA_DIR: prev.userDataDir, BETO_CACHE_DIR: prev.cacheDir } });
  rmSync(next.userDataDir, { recursive: true, force: true });
  rmSync(next.cacheDir, { recursive: true, force: true });
  return { ...next, userDataDir: prev.userDataDir, cacheDir: prev.cacheDir };
}

const hook = <T>(page: Page, name: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([n, a]) => window.__betoTest?.[n as string]?.(...(a as unknown[])), [name, args] as const) as Promise<T>;

export const getProject = (page: Page): Promise<ProjectV1 | null> => hook(page, 'getProject');
export const lastAutosaveAt = (page: Page): Promise<string | null> => hook(page, 'lastAutosaveAt');
export const renameProject = (page: Page, name: string): Promise<unknown> => hook(page, 'renameProject', name);
export const loadProject = (page: Page, project: ProjectV1): Promise<unknown> => hook(page, 'loadProject', project);

export const startDialog = (page: Page) => page.getByRole('dialog', { name: 'Màn hình bắt đầu' });
export const toolbarButton = (page: Page, name: string) => page.getByRole('toolbar').getByRole('button', { name, exact: true });

/** Start screen -> "Tạo mới" -> fill the dialog -> "Tạo". */
const ASPECT_LABELS: Record<ProjectAspect, string> = { '16:9': '16:9 (ngang)', '9:16': '9:16 (dọc)', '4:3': '4:3 (ngang)', '1:1': '1:1 (vuông)', '4:5': '4:5 (dọc)' };
export async function createViaUi(page: Page, o: { name: string; aspect: ProjectAspect; fps: 30 | 60 }): Promise<void> {
  await startDialog(page).getByRole('button', { name: 'Tạo mới', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Dự án mới' });
  await dialog.getByLabel('Tên dự án').fill(o.name);
  await dialog.getByLabel(ASPECT_LABELS[o.aspect], { exact: true }).check();
  await dialog.getByLabel(String(o.fps), { exact: true }).check();
  await dialog.getByRole('button', { name: 'Tạo', exact: true }).click();
}

/** First save through the toolbar; the system save panel is stubbed to return `filePath`. Resolves once the file exists. */
export async function saveViaToolbar(launched: LaunchedApp, filePath: string): Promise<void> {
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath });
  await toolbarButton(launched.page, 'Lưu').click();
  await expect.poll(() => existsSync(filePath), { timeout: 10_000 }).toBe(true);
}

/**
 * End-of-test cleanup that works even when the project is dirty: app.close() would wait for the close-guard modal, so the
 * process is killed. Use closeApp-style graceful close (launched.app.close()) only while the project is clean.
 */
export async function disposeApp(launched: LaunchedApp): Promise<void> {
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
