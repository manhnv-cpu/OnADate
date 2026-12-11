// Review H1: a quit that the close guard vetoes (unsaved edits) must not cancel running jobs. `before-quit` used to do it.
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, loadCleanProject } from '../support/media-import';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await loadBlankProject(launched, 'quit e2e');
});
test.afterEach(async () => {
  await loadCleanProject(launched.page);
  await closeApp(launched);
});

test('test_jobs_quit_cancelled_by_the_unsaved_guard_keeps_the_running_job_alive', { tag: '@media' }, async () => {
  // Arrange: the import makes the project dirty and starts the 4K proxy job
  const page = launched.page;
  await importFixtures(launched, ['coded-2160p30-hevc-vfr-60s.mp4']);
  await expect(page.getByTestId('media-asset').getByRole('progressbar')).toBeVisible();
  const jobs = async (): Promise<number> => {
    const r = await page.evaluate(() => window.api.invoke('job:list', {}));
    return r.ok ? r.data.jobs.length : -1;
  };
  expect(await jobs()).toBeGreaterThan(0);
  // Act: Cmd+Q path. app.quit() -> before-quit -> windows asked to close -> beforeunload cancels (unsaved edits)
  await launched.app.evaluate(({ app }) => void app.quit());
  await page.waitForTimeout(1500);
  // Assert: the window is still there and so is the job
  expect(await launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
  expect(await jobs()).toBeGreaterThan(0);
});
