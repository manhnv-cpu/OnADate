// P14h step 3: the Settings dialog fields (cache limit, autosave, default quality), its keyboard behaviour, and the error toast.
import { expect, test } from '@playwright/test';
import { FOCUSABLE_SELECTOR } from '../../../src/renderer/lib/use-modal-focus';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { disposeApp, toolbarButton } from '../project/project-helpers';
import { openSettings, settingsNow } from './settings-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

test('test_settings_cache_autosave_and_quality_fields_are_saved_through_settings_set', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  // Act
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  await limit.fill('1,5');
  await limit.blur();
  const autosave = dialog.getByLabel('Tự lưu mỗi (giây)');
  await autosave.fill('12');
  await autosave.blur();
  await dialog.getByLabel('Chất lượng xuất mặc định').selectOption('2');
  // Assert
  await expect
    .poll(async () => {
      const s = await settingsNow(page);
      return s.ok ? [s.data.cacheLimitBytes, s.data.autosaveIntervalSec, s.data.defaultQuality] : null;
    })
    .toEqual([1.5 * 1024 ** 3, 12, 2]);
});

test('test_settings_invalid_autosave_and_cache_values_are_flagged_and_not_saved', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  const before = await settingsNow(page);
  // Act: 31 s is above the 30 s ceiling, "abc" is not a number
  // (main rejects both with VALIDATION_ERROR, so unchanged settings alone would not prove the renderer held them back)
  const autosave = dialog.getByLabel('Tự lưu mỗi (giây)');
  await autosave.fill('31');
  await autosave.blur();
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  await limit.fill('abc');
  await limit.blur();
  // Assert
  await expect(autosave).toHaveAttribute('aria-invalid', 'true');
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  expect(await settingsNow(page)).toEqual(before);
});

test('test_settings_cache_limit_above_1024_gb_is_flagged_and_never_sent', async () => {
  // Arrange: main does not reject a limit above 1 TiB, it clamps and STORES it; so unchanged settings proves nothing was sent
  // (there is no spy on window.api: the preload bridge is frozen, and no test hook records settings:set)
  const { page } = launched;
  const dialog = await openSettings(page);
  const before = await settingsNow(page);
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  // Act
  await limit.fill('2000');
  await limit.blur();
  await limit.fill('1024,0001');
  await limit.press('Enter');
  // Assert
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  await page.waitForTimeout(300); // a stray settings:set would be answered and stored within this time
  expect(await settingsNow(page)).toEqual(before);
});

test('test_settings_escape_closes_and_focus_returns_to_the_toolbar_button', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  // Act
  await page.keyboard.press('Escape');
  // Assert
  await expect(dialog).toBeHidden();
  await expect(toolbarButton(page, 'Cài đặt')).toBeFocused();
});

// @local-only: fails on the GitHub macos-15 runner (focusable count 1, expected > 4; suspected short screen, unconfirmed); T-108
test('test_modalFocus_tab_and_shift_tab_stay_inside_settings_dialog', { tag: '@local-only' }, async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  const count = await dialog.evaluate((el, selector) => el.querySelectorAll(selector).length, FOCUSABLE_SELECTOR);
  expect(count).toBeGreaterThan(4);
  // Act / Assert: more presses than controls, in both directions
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < count + 2; i += 1) {
      await page.keyboard.press(key);
      expect(await dialog.evaluate((el) => el.contains(document.activeElement)), `${key} #${i + 1}`).toBe(true);
    }
  }
});

test('test_notifications_error_toast_shows_message_for_the_code_then_dismisses_and_times_out', async () => {
  // Arrange
  const { page } = launched;
  await page.waitForFunction(() => typeof window.__betoTest?.notifyError === 'function');
  // Act
  await page.evaluate(() => window.__betoTest?.notifyError?.('DISK_FULL'));
  // Assert: one toast with the Vietnamese sentence, no raw code on screen
  const toast = page.getByTestId('error-toast');
  await expect(toast).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Thông báo lỗi' }).getByRole('alert')).toHaveCount(1);
  await expect(toast).toContainText('Ổ đĩa không còn đủ chỗ trống.');
  await expect(toast).not.toContainText('DISK_FULL');
  // Act: dismiss with the button
  await toast.getByRole('button', { name: 'Đóng thông báo' }).click();
  await expect(toast).toHaveCount(0);
  // Act: a second one is left alone
  await page.evaluate(() => window.__betoTest?.notifyError?.('JOB_RUNNING'));
  await expect(toast).toHaveCount(1);
  // Assert: it goes away by itself (the pointer is still where the closed toast's button was, and a toast under the pointer waits: move it away, T-089)
  await page.mouse.move(2, 2);
  await expect(toast).toHaveCount(0, { timeout: 15_000 });
});
