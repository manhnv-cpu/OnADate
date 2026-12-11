// P14h step 3: the Settings dialog, language and cache clearing, in the real app (fields, focus and the toast: settings-fields.spec.ts).
// UI text is Vietnamese until the test switches the language.
import { expect, test } from '@playwright/test';
import { makeTransition } from '../../support/project-builder';
import { callMainHook, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, loadCleanProject, waitForProxy } from '../support/media-import';
import { createViaUi, disposeApp, relaunch, toolbarButton } from '../project/project-helpers';
import { openSettings, settingsDialog, settingsNow } from './settings-helpers';
import { makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

test('test_settings_toolbar_button_is_a_gear_icon_in_the_project_group', async () => {
  // Arrange + Act
  const { page } = launched;
  await createViaUi(page, { name: 'Nhóm', aspect: '16:9', fps: 30 });
  const button = page.locator('.toolbar-group[data-group="project"]').getByRole('button', { name: 'Cài đặt', exact: true });
  // Assert
  await expect(button).toHaveCount(1);
  await expect(button.locator('svg[data-icon="settings"]')).toHaveCount(1);
});

test('test_settings_switch_to_en_updates_ui_without_restart', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  await expect(toolbarButton(page, 'Hoàn tác')).toBeVisible();
  // Act: pick English in the open dialog
  await dialog.getByLabel('Ngôn ngữ').selectOption('en');
  // Assert: the dialog, the toolbar and <html lang> are English at once (same page, no reload), and the choice is saved
  await expect(settingsDialog(page, 'Settings')).toBeVisible();
  await expect(toolbarButton(page, 'Undo')).toBeVisible();
  await expect(toolbarButton(page, 'Hoàn tác')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect
    .poll(async () => {
      const s = await settingsNow(page);
      return s.ok ? s.data.locale : null;
    })
    .toBe('en');
});

test('test_settings_language_choice_is_applied_at_next_start', async () => {
  // Arrange: English saved in this session (the start screen has no project, so the app closes without the close guard)
  const { page } = launched;
  await page.evaluate(() => window.api.invoke('settings:set', { locale: 'en' }));
  await launched.app.close();
  // Act
  launched = await relaunch(launched);
  // Assert: the language was English when React rendered for the first time (main.tsx records it right before createRoot), so there is no
  // Vietnamese frame to flash. A paint-level "never saw Vietnamese" check is not reachable: Playwright attaches after the document loaded.
  const { page: next } = launched;
  await next.waitForFunction(() => window.__betoTest?.firstRenderLocale?.() != null);
  expect(await next.evaluate(() => window.__betoTest?.firstRenderLocale?.())).toBe('en');
  await expect(next.locator('html')).toHaveAttribute('lang', 'en');
  await expect(toolbarButton(next, 'Undo')).toBeVisible();
});

test('test_settings_crossfade_marker_aria_label_is_english_after_switching_to_en', async () => {
  // Arrange: A 0-4 s, B 3.5-7.5 s with a 0.5 s crossfade in force (moved here from the 14f review)
  const { page } = launched;
  const scene = makeScene();
  const b = { ...scene.clipB, timelineStartUs: 3_500_000 };
  const xf = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: scene.clipA.id, toClipId: b.id, durationUs: 500_000 });
  await openProject(page, { ...scene.project, clips: [scene.clipA, b], transitions: [xf] });
  const marker = page.locator(`[data-testid="crossfade-marker"][data-to-clip-id="${b.id}"]`); // a lane button since T-089, not a child of the clip
  await expect(marker).toHaveAttribute('aria-label', 'Chồng mờ 0,5 giây với clip trước, bấm để chỉnh');
  // Act
  await toolbarButton(page, 'Cài đặt').click();
  await settingsDialog(page).getByLabel('Ngôn ngữ').selectOption('en');
  // Assert
  await expect(marker).toHaveAttribute('aria-label', 'Crossfade 0.5 s with the previous clip, click to edit');
});

test('test_settings_clear_cache_shows_freed_bytes', { tag: '@media' }, async () => {
  // Arrange: a finished proxy, thumbnails and waveform in the cache (all jobs settled, so nothing is busy)
  const { page } = launched;
  await loadBlankProject(launched, 'xoá cache');
  await importFixtures(launched, ['coded-1080p30-h264-10s.mp4']);
  await waitForProxy(page);
  await expect
    .poll(async () => page.evaluate(async () => { const r = await window.api.invoke('job:list', {}); return r.ok ? r.data.jobs.length : -1; }), { timeout: 60_000 })
    .toBe(0);
  await toolbarButton(page, 'Cài đặt').click();
  const dialog = settingsDialog(page);
  const usageBefore = (await callMainHook(launched.app, 'cacheUsage')) as { bytes: number };
  expect(usageBefore.bytes).toBeGreaterThan(0);
  await expect(dialog.getByTestId('settings-cache-usage')).not.toContainText('0 B');
  // Act
  await dialog.getByRole('button', { name: 'Xoá bộ nhớ đệm' }).click();
  // Assert: the status line names a non-zero size, the cache is empty and the usage line follows
  const status = dialog.getByRole('status');
  await expect(status).toContainText(/Đã xoá bộ nhớ đệm, giải phóng \d/);
  await expect(status).not.toContainText('giải phóng 0 B');
  expect(((await callMainHook(launched.app, 'cacheUsage')) as { bytes: number }).bytes).toBe(0);
  await expect(dialog.getByTestId('settings-cache-usage')).toContainText('0 B');
  await loadCleanProject(page);
});
