// S-01 / S-07: the renderer lives on app://beto (never file://) and only the main window may use IPC.
import { homedir } from 'node:os';
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => closeApp(launched));

test('test_rendererOrigin_is_app_scheme_not_file', async () => {
  expect(await launched.page.evaluate(() => location.origin)).toBe('app://beto');
});

test('test_rendererOrigin_fetch_file_url_outside_app_is_blocked', async () => {
  // S-01: under file:// the renderer could read any user file with fetch, bypassing the path guard.
  const results = await launched.page.evaluate(async (home) => {
    const attempt = async (url: string): Promise<string> => {
      try {
        const r = await fetch(url);
        return `read ${(await r.text()).length} bytes (status ${r.status})`;
      } catch (e) {
        return `blocked: ${e instanceof Error ? e.message : String(e)}`;
      }
    };
    return [await attempt('file:///etc/hosts'), await attempt(`file://${home}/.zshrc`), await attempt(`file://${home}/Library`)];
  }, homedir());
  for (const r of results) expect(r).toMatch(/^blocked/);
});

test('test_rendererOrigin_app_protocol_serves_only_the_renderer_dir', async () => {
  const statuses = await launched.page.evaluate(async () => {
    const status = async (path: string): Promise<number | string> => {
      try {
        return (await fetch(`app://beto${path}`)).status;
      } catch {
        return 'error';
      }
    };
    return { index: await status('/index.html'), root: await status('/'), missing: await status('/nope.js'), traversal: await status('/../main/index.js'), encoded: await status('/%2e%2e/main/index.js') };
  });
  expect(statuses.index).toBe(200);
  expect(statuses.root).toBe(200);
  expect(statuses.missing).toBe(404);
  expect([404, 'error']).toContain(statuses.traversal);
  expect([404, 'error']).toContain(statuses.encoded);
});

test('test_ipc_from_a_second_window_with_trusted_url_is_rejected_as_not_main_window', async () => {
  // S-07: only the main window's webContents (main frame) may use IPC, even when its URL is the trusted app origin.
  const { app } = launched;
  // The second window must use the main window's session (persist:beto): app:// is resolved only there (audit P04 S-01), so a window
  // in the default session cannot even load the renderer (see media-protocol-session.spec.ts). Here the sender check is what is under test.
  const result = await app.evaluate(async ({ BrowserWindow, app: electronApp, session }) => {
    const second = new BrowserWindow({
      show: false,
      webPreferences: { session: session.fromPartition('persist:beto'), preload: `${electronApp.getAppPath()}/out/preload/index.js`, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    try {
      await second.loadURL('app://beto/index.html');
      return await second.webContents.executeJavaScript("window.api.invoke('job:list', {})");
    } finally {
      second.destroy();
    }
  });
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  expect(JSON.stringify(result)).toContain('untrusted sender');
});
