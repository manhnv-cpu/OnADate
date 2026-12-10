// T-089 (UI review Medium 8, PM Q4 + Q7): the cache limit has a 1 GB floor in the dialog, a wrong value is explained in words (not only a red
// border), and a typed-but-invalid draft survives saving ANOTHER field: only the saved field's draft is reset.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { disposeApp } from '../project/project-helpers';
import { openSettings, settingsNow } from './settings-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

const GIB = 1024 ** 3;

test('test_settings_cache_limit_below_1_gb_is_flagged_with_text_and_never_sent', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  const before = await settingsNow(page);
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  // Act: 0 and 0,5 are below the floor
  await limit.fill('0');
  await limit.blur();
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  await limit.fill('0,5');
  await limit.press('Enter');
  // Assert: the message names the range, is tied to the field, and nothing was stored
  await expect(dialog.getByTestId('settings-cache-limit-error')).toHaveText('Nhập một số từ 1 đến 1.024 GB.');
  await expect(limit).toHaveAccessibleDescription(/Nhập một số từ 1 đến 1\.024 GB\./);
  await page.waitForTimeout(300);
  expect(await settingsNow(page)).toEqual(before);
  // Act: 1 GB is the smallest valid value
  await limit.fill('1');
  await limit.blur();
  // Assert: saved, flag and message gone
  await expect.poll(async () => ((await settingsNow(page)) as { data: { cacheLimitBytes: number } }).data.cacheLimitBytes).toBe(GIB);
  await expect(limit).not.toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByTestId('settings-cache-limit-error')).toHaveCount(0);
});

test('test_settings_invalid_autosave_shows_a_text_error', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  const autosave = dialog.getByLabel('Tự lưu mỗi (giây)');
  // Act
  await autosave.fill('31');
  await autosave.blur();
  // Assert
  await expect(dialog.getByTestId('settings-autosave-error')).toHaveText('Nhập số giây nguyên từ 1 đến 30.');
  await expect(autosave).toHaveAccessibleDescription(/Nhập số giây nguyên từ 1 đến 30\./);
});

test('test_settings_saving_quality_or_autosave_keeps_an_invalid_cache_limit_draft', async () => {
  // Arrange: an invalid cache limit typed and left
  const { page } = launched;
  const dialog = await openSettings(page);
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  await limit.fill('1,5x');
  await limit.blur();
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  // Act: a select saves at once, then a valid autosave is saved
  await dialog.getByLabel('Chất lượng xuất mặc định').selectOption('2');
  await expect.poll(async () => ((await settingsNow(page)) as { data: { defaultQuality: number } }).data.defaultQuality).toBe(2);
  const autosave = dialog.getByLabel('Tự lưu mỗi (giây)');
  await autosave.fill('12');
  await autosave.blur();
  await expect.poll(async () => ((await settingsNow(page)) as { data: { autosaveIntervalSec: number } }).data.autosaveIntervalSec).toBe(12);
  // Assert: the draft, its flag and its message are all still there
  await expect(limit).toHaveValue('1,5x');
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByTestId('settings-cache-limit-error')).toBeVisible();
});

test('test_settings_saving_the_cache_limit_keeps_an_invalid_autosave_draft', async () => {
  // Arrange
  const { page } = launched;
  const dialog = await openSettings(page);
  const autosave = dialog.getByLabel('Tự lưu mỗi (giây)');
  await autosave.fill('abc');
  await autosave.blur();
  await expect(autosave).toHaveAttribute('aria-invalid', 'true');
  // Act
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  await limit.fill('2');
  await limit.blur();
  await expect.poll(async () => ((await settingsNow(page)) as { data: { cacheLimitBytes: number } }).data.cacheLimitBytes).toBe(2 * GIB);
  // Assert
  await expect(autosave).toHaveValue('abc');
  await expect(autosave).toHaveAttribute('aria-invalid', 'true');
});
