// T-071: Tab / Shift+Tab never leave a modal dialog, and closing About / Export puts focus back on the button that opened it.
// One trap test per dialog of the app (start screen, new project, About, Export, relink, close guard, recovery).
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { FOCUSABLE_SELECTOR } from '../../../src/renderer/lib/use-modal-focus';
import { makeProject } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { relinkDialog, reopenViaToolbar, saveProjectAndMoveMedia } from '../relink/relink-helpers';
import { createViaUi, disposeApp, lastAutosaveAt, loadProject, relaunch, renameProject, startDialog, toolbarButton } from '../project/project-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched)); // the project is often dirty: closing would wait for the close guard

/** Presses Tab (then Shift+Tab) more often than the dialog has focusable elements; focus must stay inside after every press. */
async function expectFocusTrapped(page: Page, dialog: Locator): Promise<void> {
  const count = await dialog.evaluate((el, selector) => el.querySelectorAll(selector).length, FOCUSABLE_SELECTOR);
  expect(count).toBeGreaterThan(0);
  const inside = (): Promise<boolean> => dialog.evaluate((el) => el.contains(document.activeElement));
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < count + 2; i += 1) {
      await page.keyboard.press(key);
      expect(await inside(), `focus left the dialog after ${key} #${i + 1}`).toBe(true);
    }
  }
}

test('test_modalFocus_tab_and_shift_tab_stay_inside_start_screen', async () => {
  // Arrange
  const { page } = launched;
  const dialog = startDialog(page);
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_new_project_dialog', async () => {
  // Arrange
  const { page } = launched;
  await startDialog(page).getByRole('button', { name: 'Tạo mới', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Dự án mới' });
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_about_dialog', async () => {
  // Arrange
  const { page } = launched;
  await loadProject(page, makeProject({ name: 'focus about' }));
  await page.locator('section.about').getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: 'Giới thiệu BETO' });
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_export_dialog', async () => {
  // Arrange
  const { page } = launched;
  await loadProject(page, makeProject({ name: 'focus export' }));
  await toolbarButton(page, 'Xuất video').click();
  const dialog = page.getByTestId('export-dialog');
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_relink_dialog', { tag: '@media' }, async () => {
  // Arrange: a saved project whose media file moved, reopened through the toolbar
  const { page } = launched;
  const moved = await saveProjectAndMoveMedia(launched, ['coded-1080p30-h264-10s.mp4']);
  await reopenViaToolbar(launched, moved.projectPath);
  const dialog = relinkDialog(page);
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_close_guard_dialog', async () => {
  // Arrange: an unsaved edit, then a window close attempt
  const { page } = launched;
  await createViaUi(page, { name: 'Bẩn', aspect: '16:9', fps: 30 });
  await renameProject(page, 'Bẩn hơn');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  const dialog = page.getByRole('alertdialog', { name: 'Lưu thay đổi?' });
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_tab_and_shift_tab_stay_inside_recovery_prompt', async () => {
  // Arrange: an autosave exists, the app is killed, the next launch offers recovery
  let { page } = launched;
  await page.evaluate(() => window.api.invoke('settings:set', { autosaveIntervalSec: 1 }));
  await loadProject(page, makeProject({ name: 'khôi phục' }));
  await renameProject(page, 'đổi');
  await expect.poll(() => lastAutosaveAt(page), { timeout: 15_000 }).not.toBeNull();
  launched.app.process().kill('SIGKILL');
  await launched.app.waitForEvent('close').catch(() => undefined);
  launched = await relaunch(launched);
  page = launched.page;
  const dialog = page.getByRole('alertdialog', { name: 'Khôi phục dự án chưa lưu' });
  await expect(dialog).toBeVisible();
  // Act / Assert
  await expectFocusTrapped(page, dialog);
});

test('test_modalFocus_closing_about_returns_focus_to_its_open_button', async () => {
  // Arrange
  const { page } = launched;
  await loadProject(page, makeProject({ name: 'focus about' }));
  const opener = page.locator('section.about').getByRole('button');
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'Giới thiệu BETO' })).toBeVisible();
  // Act
  await page.keyboard.press('Escape');
  // Assert
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('test_modalFocus_closing_export_returns_focus_to_toolbar_export_button', async () => {
  // Arrange
  const { page } = launched;
  await loadProject(page, makeProject({ name: 'focus export' }));
  const opener = toolbarButton(page, 'Xuất video');
  await opener.click();
  await expect(page.getByTestId('export-dialog')).toBeVisible();
  // Act
  await page.keyboard.press('Escape');
  // Assert
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('test_modalFocus_closing_about_when_its_opener_left_the_dom_does_not_throw_and_focus_falls_to_body', async () => {
  // Arrange: the opener is removed while the dialog is open; the hook has no fallback target, so focus ends on <body>
  const { page } = launched;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await loadProject(page, makeProject({ name: 'focus about' }));
  const opener = page.locator('section.about').getByRole('button');
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'Giới thiệu BETO' })).toBeVisible();
  await opener.evaluate((el) => el.remove());
  // Act
  await page.keyboard.press('Escape');
  // Assert
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(errors).toEqual([]);
});

test('test_modalFocus_lower_dialog_closing_while_the_upper_one_stays_open_keeps_focus_in_the_upper_one', async () => {
  // Arrange: Export (z 56) is open, About (z 60) is opened over it
  const { page } = launched;
  await loadProject(page, makeProject({ name: 'focus stack' }));
  await toolbarButton(page, 'Xuất video').click();
  const exportDialog = page.getByTestId('export-dialog');
  await expect(exportDialog).toBeVisible();
  await page.locator('section.about').getByRole('button').dispatchEvent('click'); // the overlay covers the button: click it from script
  const about = page.getByRole('dialog', { name: 'Giới thiệu BETO' });
  await expect(about).toBeVisible();
  // Act: the lower dialog closes (Escape on it; the event is stopped at the document so About's window listener does not see it)
  await exportDialog.evaluate((el) => {
    document.addEventListener('keydown', (e) => e.stopPropagation(), { once: true });
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await expect(exportDialog).toHaveCount(0);
  // Assert: focus was not handed back to the toolbar button under About; Tab still stays inside About
  expect(await about.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await expectFocusTrapped(page, about);
});
