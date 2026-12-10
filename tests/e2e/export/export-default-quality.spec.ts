// P14h (Q3 of T-085): the export dialog starts with the "default export quality" of the Settings dialog (AppSettings.defaultQuality).
// A project that already remembers its last export (lastExport) keeps that choice; picking another quality in the export dialog
// does not write back to the settings.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeProject } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi, disposeApp, toolbarButton } from '../project/project-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

const storedQuality = async (page: Page): Promise<number | null> => {
  const s = await page.evaluate(() => window.api.invoke('settings:get', {}));
  return s.ok ? s.data.defaultQuality : null;
};
const exportDialog = (page: Page) => page.getByTestId('export-dialog');
const qualityRadio = (page: Page, name: string) => exportDialog(page).getByRole('radio', { name });

/** Picks "Cao (file lớn)" as the default in the Settings dialog (the real flow) and closes it. */
async function chooseHighInSettings(page: Page): Promise<void> {
  await toolbarButton(page, 'Cài đặt').click();
  await page.getByRole('dialog', { name: 'Cài đặt', exact: true }).getByLabel('Chất lượng xuất mặc định').selectOption('2');
  await expect.poll(() => storedQuality(page)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Cài đặt', exact: true })).toBeHidden();
}

test('test_export_dialog_opens_with_the_default_quality_chosen_in_settings', async () => {
  // Arrange: a new project (no lastExport), default quality set to High in Settings
  const { page } = launched;
  await createViaUi(page, { name: 'Chất lượng mặc định', aspect: '16:9', fps: 30 });
  await chooseHighInSettings(page);
  // Act
  await page.getByRole('button', { name: 'Xuất video' }).click();
  // Assert
  await expect(exportDialog(page)).toBeVisible();
  await expect(qualityRadio(page, 'Cao (file lớn)')).toBeChecked();
  await expect(qualityRadio(page, 'Vừa')).not.toBeChecked();
});

test('test_export_changing_quality_in_the_dialog_does_not_change_the_settings_default', async () => {
  // Arrange
  const { page } = launched;
  await createViaUi(page, { name: 'Không ghi ngược', aspect: '16:9', fps: 30 });
  await chooseHighInSettings(page);
  await page.getByRole('button', { name: 'Xuất video' }).click();
  await expect(qualityRadio(page, 'Cao (file lớn)')).toBeChecked();
  // Act
  await qualityRadio(page, 'Thấp (file nhỏ)').check();
  await page.waitForTimeout(300); // a write-back would need a round trip to main
  // Assert
  await expect(qualityRadio(page, 'Thấp (file nhỏ)')).toBeChecked();
  expect(await storedQuality(page)).toBe(2);
});

test('test_export_dialog_keeps_the_projects_last_export_quality_over_the_settings_default', async () => {
  // Arrange: the project exported at Low before; the default is High
  const { page } = launched;
  await createViaUi(page, { name: 'Đã xuất trước', aspect: '16:9', fps: 30 });
  await chooseHighInSettings(page);
  const project = makeProject({ name: 'Đã xuất trước', lastExport: { presetId: '1080p', quality: 0, burnSubtitles: true } });
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
  // Act
  await page.getByRole('button', { name: 'Xuất video' }).click();
  // Assert
  await expect(qualityRadio(page, 'Thấp (file nhỏ)')).toBeChecked();
});
