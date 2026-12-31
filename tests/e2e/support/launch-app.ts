// Starts the real Electron app (built with BETO_TEST_HOOKS=1) with throwaway userData/cache directories.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';

export const REPO_ROOT = resolve(__dirname, '../../..');

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  userDataDir: string;
  cacheDir: string;
}

/** `args` are Electron/Chromium switches placed before the app path (e.g. a fake capture device); none are added by default. */
export async function launchApp(o: { env?: Record<string, string>; args?: string[] } = {}): Promise<LaunchedApp> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'beto-e2e-ud-'));
  const cacheDir = mkdtempSync(join(tmpdir(), 'beto-e2e-cache-'));
  // A host shell may export ELECTRON_RUN_AS_NODE=1; the Electron binary would then behave as plain Node and fail to launch (P00 spike).
  const base: Record<string, string | undefined> = { ...process.env };
  delete base.ELECTRON_RUN_AS_NODE;
  const env = { ...base, BETO_USER_DATA_DIR: userDataDir, BETO_CACHE_DIR: cacheDir, ...o.env } as Record<string, string>;
  try {
    const app = await electron.launch({ args: [...(o.args ?? []), REPO_ROOT], cwd: REPO_ROOT, env });
    const page = await app.firstWindow();
    // The desktop's real mouse cursor can reach the window (self-hosted runner) and override Playwright's hover with a trusted
    // pointerleave. Playwright drives input inside Chromium, so ignoring OS mouse events does not affect it.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setIgnoreMouseEvents(true)));
    await page.waitForLoadState('domcontentloaded');
    return { app, page, userDataDir, cacheDir };
  } catch (err) {
    rmSync(userDataDir, { recursive: true, force: true });
    rmSync(cacheDir, { recursive: true, force: true });
    throw err;
  }
}

/** Closes the app and deletes its throwaway directories. */
export async function closeApp(launched: LaunchedApp): Promise<void> {
  try {
    await launched.app.close();
  } finally {
    rmSync(launched.userDataDir, { recursive: true, force: true });
    rmSync(launched.cacheDir, { recursive: true, force: true });
  }
}

/** Replaces dialog.showOpenDialog / showSaveDialog in the main process with a function returning `result`. */
export async function stubDialog(app: ElectronApplication, method: 'showOpenDialog' | 'showSaveDialog', result: unknown): Promise<void> {
  await app.evaluate(
    ({ dialog }, args) => {
      Object.assign(dialog, { [args.method]: async () => args.result });
    },
    { method, result },
  );
}

/** Calls a hook registered with registerMainTestHook (only present in builds made with BETO_TEST_HOOKS=1). */
export async function callMainHook(app: ElectronApplication, name: string, ...args: unknown[]): Promise<unknown> {
  return app.evaluate((_electron, call) => globalThis.__betoMainTest?.[call.name]?.(...call.args), { name, args });
}
