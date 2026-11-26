// AC-039: renderer is sandboxed, isolated, has no Node, and cannot open windows or navigate away.
import { realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { callMainHook, closeApp, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => closeApp(launched));

test('test_window_webPreferences_all_windows_sandboxed_isolated_no_node', async () => {
  // Arrange + Act
  const prefs = await launched.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => {
      const p = w.webContents.getLastWebPreferences();
      return { sandbox: p.sandbox, contextIsolation: p.contextIsolation, nodeIntegration: p.nodeIntegration, nodeIntegrationInWorker: p.nodeIntegrationInWorker, webSecurity: p.webSecurity, allowRunningInsecureContent: p.allowRunningInsecureContent };
    }),
  );
  // Assert
  expect(prefs.length).toBeGreaterThanOrEqual(1);
  for (const p of prefs) {
    expect(p).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false });
    expect(p.webSecurity).not.toBe(false);
    expect(p.allowRunningInsecureContent).not.toBe(true);
  }
});

test('test_preload_exposes_only_contract_api', async () => {
  const { page } = launched;
  const surface = await page.evaluate(() => ({
    apiKeys: Object.keys(window.api).sort(),
    hasRequire: typeof require !== 'undefined',
    hasProcess: typeof process !== 'undefined',
    hasIpcRenderer: 'ipcRenderer' in window,
    hasElectron: 'electron' in window,
  }));
  expect(surface).toEqual({ apiKeys: ['invoke', 'on', 'registerDroppedFiles'], hasRequire: false, hasProcess: false, hasIpcRenderer: false, hasElectron: false });
});

test('test_preload_invoke_internal_channel_registerDropped_is_not_callable_from_renderer', async () => {
  // A compromised renderer must not be able to register arbitrary paths with the path guard.
  const result = await launched.page.evaluate(() => window.api.invoke('dialog:registerDropped' as never, { paths: ['/etc/passwd'] } as never));
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  expect(await callMainHook(launched.app, 'resolveAllowed', '/etc/passwd', 'read')).toBeNull();
});

test('test_preload_registerDroppedFiles_non_array_returns_VALIDATION_ERROR_instead_of_throwing', async () => {
  const result = await launched.page.evaluate(() => window.api.registerDroppedFiles('not-an-array' as never));
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
});

test('test_preload_invoke_unknown_channel_returns_VALIDATION_ERROR_without_reaching_main', async () => {
  const result = await launched.page.evaluate(() => window.api.invoke('x:y' as never, {} as never));
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', retryable: false } });
});

test('test_main_router_invalid_payload_returns_VALIDATION_ERROR', async () => {
  const result = await launched.page.evaluate(() => window.api.invoke('project:open', { path: 'not/absolute' }));
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
});

test('test_window_open_and_navigation_are_blocked', async () => {
  const { page, app } = launched;
  const startUrl = page.url();
  const openReturnedNull = await page.evaluate(() => window.open('https://example.com', '_blank') === null);
  await page.evaluate(() => void (window.location.href = 'https://example.com/'));
  await page.waitForTimeout(500);
  expect(openReturnedNull).toBe(true);
  expect(page.url()).toBe(startUrl);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
});

test('test_renderer_csp_allows_only_self_and_beto_media', async () => {
  const csp = await launched.page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain('beto-media:');
  expect(csp).not.toMatch(/https?:|\*|unsafe-eval/);
  // page.evaluate runs through CDP and bypasses CSP, so probe with a real inline <script> and a real network request.
  const violations = await launched.page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen: string[] = [];
        document.addEventListener('securitypolicyviolation', (e) => seen.push(e.violatedDirective));
        const inline = document.createElement('script');
        inline.textContent = 'void 0';
        document.head.appendChild(inline);
        fetch('https://example.com/').catch(() => undefined);
        setTimeout(() => resolve(seen), 1000);
      }),
  );
  expect(violations.some((d) => d.startsWith('script-src'))).toBe(true);
  expect(violations.some((d) => d.startsWith('connect-src'))).toBe(true);
});

test('test_dialog_openMedia_registers_chosen_paths_with_path_guard', async () => {
  const { app, page, userDataDir } = launched;
  const clip = join(userDataDir, 'beto-e2e-clip.mp4'); // a real file: main now vets existence and type too
  writeFileSync(clip, 'x');
  await stubDialog(app, 'showOpenDialog', { canceled: false, filePaths: [clip] });
  const result = await page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
  // main hands back the canonical path (symlinks such as macOS /var -> /private/var resolved), the string later calls must use
  expect(result).toEqual({ ok: true, data: { paths: [realpathSync(clip)], skipped: [] } });
  expect(await callMainHook(app, 'resolveAllowed', clip, 'read')).toBe(realpathSync(clip));
  expect(await callMainHook(app, 'resolveAllowed', clip, 'write')).toBeNull(); // picked media is read-only
  expect(await callMainHook(app, 'resolveAllowed', join(userDataDir, 'other.mp4'), 'read')).toBeNull();
});

test('test_dialog_openMedia_cancelled_returns_empty_paths', async () => {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: true, filePaths: [] });
  const result = await launched.page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
  expect(result).toEqual({ ok: true, data: { paths: [], skipped: [] } });
});

test('test_preload_registerDroppedFiles_ignores_files_without_disk_path', async () => {
  // A File built in JS has no path on disk, so webUtils.getPathForFile returns '' and nothing may be registered.
  const result = await launched.page.evaluate(() => window.api.registerDroppedFiles([new File(['x'], 'virtual.mp4')]));
  expect(result).toEqual({ ok: true, data: { paths: [], skipped: [] } });
});

test('test_preload_registerDroppedFiles_registers_real_file_path_with_path_guard', async () => {
  // Arrange: setInputFiles yields File objects that really live on disk, like a Finder drop does
  const { page, app, userDataDir } = launched;
  const file = join(userDataDir, 'dropped-clip.mp4');
  writeFileSync(file, 'not really a video');
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.id = 'drop-probe';
    document.body.appendChild(input);
  });
  await page.setInputFiles('#drop-probe', file);
  // Act
  const result = await page.evaluate(() => window.api.registerDroppedFiles(Array.from((document.getElementById('drop-probe') as HTMLInputElement).files ?? [])));
  // Assert
  expect(result.ok).toBe(true);
  const paths = result.ok ? result.data.paths : [];
  expect(result.ok ? result.data.skipped : null).toEqual([]);
  expect(paths).toHaveLength(1);
  expect(realpathSync(paths[0] ?? '')).toBe(realpathSync(file));
  expect(await callMainHook(app, 'resolveAllowed', file, 'read')).toBe(realpathSync(file));
  expect(await callMainHook(app, 'resolveAllowed', file, 'write')).toBeNull();
});

test('test_appPaths_env_override_points_userData_to_temp_dir_in_unpackaged_build', async () => {
  const paths = (await callMainHook(launched.app, 'appPaths')) as { userData: string; cache: string };
  expect(realpathSync(paths.userData)).toBe(realpathSync(launched.userDataDir));
  expect(realpathSync(paths.cache)).toBe(realpathSync(launched.cacheDir));
});

test('test_testHooks_present_in_test_build', async () => {
  expect(await launched.page.evaluate(() => typeof window.__betoTest)).toBe('object');
});
