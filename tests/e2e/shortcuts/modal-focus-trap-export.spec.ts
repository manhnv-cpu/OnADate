// T-071 follow-up (review of 14g, H1 + M2) on the real export dialog: while an export runs the controls of the disabled fieldsets
// are not focus stops, so Tab / Shift+Tab wrap between the enabled buttons; and the overwrite prompt is a ring of its own.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { closeApp, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { loadCleanProject } from '../support/media-import';
import { openSixtySecondProject, outputFolder, startExport, waitForPercent } from '../export/export-helpers';

test.setTimeout(240_000);
let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openSixtySecondProject(launched);
});
test.afterEach(async () => {
  await launched.page.getByTestId('export-cancel').click({ timeout: 1000 }).catch(() => undefined); // a failed test must not leave the export running
  await loadCleanProject(launched.page);
  await closeApp(launched);
});

const activeTestId = (page: Page): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);

test('test_modalFocus_export_running_tab_wraps_between_the_enabled_buttons_not_the_disabled_fieldsets', { tag: '@media' }, async () => {
  // Arrange: a running export: presets, qualities and the subtitle box are disabled; Cancel, Export (aria-disabled) and Close are the stops
  const { page } = launched;
  await startExport(launched, join(outputFolder(), 'focus-running.mp4'));
  await waitForPercent(page, 1);
  const first = page.getByTestId('export-cancel');
  const last = page.getByTestId('export-start'); // T-089: the buttons read Cancel, Close, Export (the primary action last)
  // Act / Assert: Tab on the last enabled stop wraps to the first enabled one, Shift+Tab on the first goes back to the last
  await last.focus();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  // Assert: several laps in both directions never leave the dialog
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press(key);
      expect(await page.getByTestId('export-dialog').evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
  }
  await first.click();
  await expect(page.getByTestId('export-cancelled')).toBeVisible({ timeout: 5000 });
});

test('test_modalFocus_overwrite_prompt_tab_cycles_only_its_two_buttons_and_no_closes_it', { tag: '@media' }, async () => {
  // Arrange: the chosen file exists, so main answers "exists" and the prompt shows inside the export dialog
  const { page } = launched;
  const file = join(outputFolder(), 'exists.mp4');
  writeFileSync(file, 'x');
  await page.getByRole('button', { name: 'Xuất video' }).click();
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: file });
  await page.getByTestId('export-start').click();
  const prompt = page.getByTestId('export-overwrite');
  await expect(prompt).toBeVisible();
  await expect(page.getByTestId('export-overwrite-yes')).toBeFocused();
  // Act / Assert: Tab and Shift+Tab alternate between the two buttons of the prompt only
  const seen = new Set<string | null>();
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    expect(await prompt.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    seen.add(await activeTestId(page));
  }
  expect(seen.size).toBe(2);
  // Assert: "No" is reachable by keyboard and closes only the prompt
  await page.getByRole('button', { name: 'Giữ file cũ', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(prompt).toHaveCount(0);
  await expect(page.getByTestId('export-dialog')).toBeVisible();
});
