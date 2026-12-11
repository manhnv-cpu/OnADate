// About dialog (AC-034): the facts main reports (app:getInfo) and the licence table, in the real app.
import { expect, test } from '@playwright/test';
import { FFMPEG_SOURCE_SHA256, FFMPEG_SOURCE_URL, LICENCE_ROWS } from '../../../src/renderer/features/about/about-licences';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi } from '../project/project-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => closeApp(launched));

const openAbout = async () => {
  const { page } = launched;
  // The start screen covers the status bar until a project exists.
  await createViaUi(page, { name: 'Giới thiệu', aspect: '16:9', fps: 30 });
  await page.locator('section.about').getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: 'Giới thiệu BETO' });
  await expect(dialog).toBeVisible();
  return dialog;
};

test('test_about_dialog_shows_version_ffmpeg_lgpl_source_and_configure_line', { tag: '@media' }, async () => {
  // Arrange + Act
  const dialog = await openAbout();
  // Assert
  await expect(dialog).toContainText('0.1.0');
  await expect(dialog).toContainText('9.0.2');
  await expect(dialog).toContainText('LGPL-2.1-or-later');
  await expect(dialog).toContainText(FFMPEG_SOURCE_URL);
  await expect(dialog).toContainText(FFMPEG_SOURCE_SHA256);
  await expect(dialog).toContainText('--enable-videotoolbox');
  await expect(dialog).not.toContainText('--enable-gpl');
  await expect(dialog.locator('tbody tr')).toHaveCount(LICENCE_ROWS.length);
});

test('test_about_dialog_escape_closes', async () => {
  // Arrange
  const dialog = await openAbout();
  // Act
  await launched.page.keyboard.press('Escape');
  // Assert
  await expect(dialog).toBeHidden();
});
