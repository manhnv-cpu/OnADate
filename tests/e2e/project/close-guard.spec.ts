// Closing with unsaved edits asks Lưu / Bỏ / Huỷ instead of closing (beforeunload is cancelled).
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi, disposeApp, lastAutosaveAt, renameProject, saveViaToolbar, toolbarButton } from './project-helpers';

let launched: LaunchedApp;
let work: string;
test.beforeEach(async () => {
  launched = await launchApp();
  work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
});
test.afterEach(async () => disposeApp(launched));

const tryClose = () =>
  launched.page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

test('test_closeGuard_clean_project_does_not_block_close', async () => {
  await createViaUi(launched.page, { name: 'Sạch', aspect: '16:9', fps: 30 });
  expect(await tryClose()).toBe(false);
});

test('test_closeGuard_dirty_project_blocks_close_and_cancel_keeps_it_open', async () => {
  // Arrange
  await createViaUi(launched.page, { name: 'Bẩn', aspect: '16:9', fps: 30 });
  await renameProject(launched.page, 'Bẩn hơn');
  // Act
  expect(await tryClose()).toBe(true);
  const ask = launched.page.getByRole('alertdialog', { name: 'Lưu thay đổi?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Huỷ', exact: true }).click();
  // Assert
  await expect(ask).toBeHidden();
  await expect(launched.page.getByTestId('project-status')).toContainText('chưa lưu');
});

/** A saved project with one unsaved edit that has also been autosaved (interval 1 s). Returns the file path. */
async function savedProjectWithAutosavedEdit(name: string): Promise<string> {
  const { page } = launched;
  await page.evaluate(() => window.api.invoke('settings:set', { autosaveIntervalSec: 1 }));
  await createViaUi(page, { name: 'Gốc', aspect: '16:9', fps: 30 });
  const file = join(work, 'g.beto.json');
  await saveViaToolbar(launched, file);
  await renameProject(page, name);
  await expect.poll(() => lastAutosaveAt(page), { timeout: 15_000 }).not.toBeNull();
  return file;
}
const autosaveFiles = (): string[] => readdirSync(join(launched.userDataDir, 'autosave')).filter((n) => n.endsWith('.json'));

test('test_closeGuard_save_branch_writes_the_file_and_closes_the_window', async () => {
  // Arrange
  const file = await savedProjectWithAutosavedEdit('Lưu khi đóng');
  expect(autosaveFiles()).toHaveLength(1);
  expect(await tryClose()).toBe(true);
  const closed = launched.page.waitForEvent('close');
  // Act
  await launched.page.getByRole('alertdialog', { name: 'Lưu thay đổi?' }).getByRole('button', { name: 'Lưu', exact: true }).click();
  await closed;
  // Assert: saved to the known file without another dialog, and the autosave went with the manual save
  expect((JSON.parse(readFileSync(file, 'utf8')) as { name: string }).name).toBe('Lưu khi đóng');
  expect(autosaveFiles()).toEqual([]);
});

test('test_closeGuard_discard_branch_closes_without_saving_and_deletes_the_autosave', async () => {
  // Arrange
  const file = await savedProjectWithAutosavedEdit('Bỏ khi đóng');
  expect(autosaveFiles()).toHaveLength(1);
  expect(await tryClose()).toBe(true);
  const closed = launched.page.waitForEvent('close');
  // Act
  await launched.page.getByRole('alertdialog', { name: 'Lưu thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  await closed;
  // Assert
  expect((JSON.parse(readFileSync(file, 'utf8')) as { name: string }).name).toBe('Gốc');
  expect(autosaveFiles()).toEqual([]);
});

test('test_closeGuard_discard_then_cancelled_new_project_keeps_the_autosave_M3', async () => {
  // Arrange: "Bỏ thay đổi" is answered, but the user then cancels the New project dialog
  await savedProjectWithAutosavedEdit('Vẫn đang sửa');
  await toolbarButton(launched.page, 'Tạo mới').click();
  await launched.page.getByRole('alertdialog', { name: 'Lưu thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  const dialog = launched.page.getByRole('dialog', { name: 'Dự án mới' });
  await expect(dialog).toBeVisible();
  // Act
  await dialog.getByRole('button', { name: 'Huỷ', exact: true }).click();
  // Assert: the old project is still open and dirty, and its autosave file is still on disk
  await expect(launched.page.getByTestId('project-status')).toContainText('Vẫn đang sửa');
  expect(autosaveFiles()).toHaveLength(1);
  expect(existsSync(join(launched.userDataDir, 'autosave'))).toBe(true);
});
