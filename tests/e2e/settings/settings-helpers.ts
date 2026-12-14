// Shared by the settings e2e specs: the dialog locator, the stored settings, and the toolbar route into the dialog.
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { toolbarButton, createViaUi } from '../project/project-helpers';

export const settingsDialog = (page: Page, name = 'Cài đặt'): Locator => page.getByRole('dialog', { name, exact: true });
export const settingsNow = (page: Page) => page.evaluate(() => window.api.invoke('settings:get', {}));

/** Opens the dialog from the toolbar (a project exists, so the start screen no longer covers it). */
export async function openSettings(page: Page): Promise<Locator> {
  await createViaUi(page, { name: 'Cài đặt e2e', aspect: '16:9', fps: 30 });
  await toolbarButton(page, 'Cài đặt').click();
  const dialog = settingsDialog(page);
  await expect(dialog).toBeVisible();
  // While settings:get is pending the dialog holds only its title, a loading line and the Close button; the fields come after (SettingsDialog.tsx).
  // Wait for the first field, so a caller that counts or reads controls never sees the half-loaded dialog.
  await expect(dialog.getByLabel('Ngôn ngữ')).toBeVisible();
  return dialog;
}
