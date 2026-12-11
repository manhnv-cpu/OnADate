// Review R1 (wiring without a failing test): the cache limit is AppSettings.cacheLimitBytes, read live. Lowering it in the
// settings must trim the cache without a restart (media-ipc.ts: limitBytes + wireCacheLimit).
import { expect, test } from '@playwright/test';
import { callMainHook, closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, loadCleanProject, waitForProxy } from '../support/media-import';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await loadBlankProject(launched, 'cache limit e2e');
});
test.afterEach(async () => {
  await loadCleanProject(launched.page);
  await closeApp(launched);
});

const usageBytes = async (): Promise<number> => ((await callMainHook(launched.app, 'cacheUsage')) as { bytes: number }).bytes;

test('test_cache_lowering_the_limit_in_settings_evicts_derived_files_without_a_restart', { tag: '@media' }, async () => {
  // Arrange: a finished set of derived files (all jobs settled, so no key is busy)
  const page = launched.page;
  await importFixtures(launched, ['coded-1080p30-h264-10s.mp4']);
  await waitForProxy(page);
  await expect
    .poll(async () => page.evaluate(async () => { const r = await window.api.invoke('job:list', {}); return r.ok ? r.data.jobs.length : -1; }), { timeout: 60_000 })
    .toBe(0);
  expect(await usageBytes()).toBeGreaterThan(0);
  // Act: 1 byte is below any entry
  const set = await page.evaluate(() => window.api.invoke('settings:set', { cacheLimitBytes: 1 }));
  // Assert
  expect(set.ok).toBe(true);
  await expect.poll(usageBytes, { timeout: 15_000 }).toBe(0);
});
