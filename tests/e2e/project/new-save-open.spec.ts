// AC-001 (new 9:16 30 fps project is saved with the right shape) and AC-002 (reopen after a restart is deep-equal).
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi, disposeApp, getProject, relaunch, renameProject, saveViaToolbar, startDialog, toolbarButton } from './project-helpers';

let launched: LaunchedApp;
let work: string;
test.beforeEach(async () => {
  launched = await launchApp();
  work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
});
test.afterEach(async () => disposeApp(launched));

test('test_newProject_9x16_30fps_saved_json_has_schemaVersion3_1080x1920_fps30', async () => {
  // Arrange: the start screen is what a fresh launch shows
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  // Act
  await createViaUi(page, { name: 'Vlog dọc', aspect: '9:16', fps: 30 });
  const file = join(work, 'vlog.beto.json');
  await saveViaToolbar(launched, file);
  await expect(page.getByTestId('project-status')).toHaveText('Vlog dọc');
  // Assert: the JSON on disk (AC-001) and the in-app project agree
  const onDisk = JSON.parse(readFileSync(file, 'utf8')) as { schemaVersion: number; settings: { width: number; height: number; fps: number; aspect: string }; tracks: { kind: string }[] };
  expect(onDisk.schemaVersion).toBe(3); // v3 since T-111
  expect(onDisk.settings).toMatchObject({ aspect: '9:16', width: 1080, height: 1920, fps: 30 });
  expect(onDisk.tracks.map((t) => t.kind)).toEqual(['video', 'video', 'audio', 'audio', 'text', 'subtitle']);
  const inApp = await getProject(page);
  expect(inApp?.settings.width).toBeLessThan(inApp?.settings.height ?? 0); // vertical frame
});

test('test_project_reopen_after_restart_deep_equal', async () => {
  // Arrange: create, edit, save by hand
  await createViaUi(launched.page, { name: 'Gốc', aspect: '16:9', fps: 60 });
  await renameProject(launched.page, 'Đã sửa');
  const file = join(work, 'p.beto.json');
  await saveViaToolbar(launched, file);
  await expect(launched.page.getByTestId('project-status')).toHaveText('Đã sửa'); // no "unsaved" marker
  const before = await getProject(launched.page);
  await closeAppKeepingData();
  // Act: restart on the same user data and open through the start screen (read grant from the dialog stub)
  launched = await relaunch(launched);
  await expect(startDialog(launched.page)).toBeVisible();
  await expect(startDialog(launched.page).getByText('Đã sửa')).toBeVisible(); // it is also in the recent list
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
  await startDialog(launched.page).getByRole('button', { name: 'Mở', exact: true }).click();
  await expect(launched.page.getByTestId('project-status')).toHaveText('Đã sửa');
  // Assert (AC-002)
  expect(await getProject(launched.page)).toEqual(before);
  // M9: the opened file is writable, so Cmd+S works without another dialog
  await renameProject(launched.page, 'Sau khi mở lại');
  await toolbarButton(launched.page, 'Lưu').click();
  await expect(launched.page.getByTestId('project-status')).toHaveText('Sau khi mở lại');
  expect((JSON.parse(readFileSync(file, 'utf8')) as { name: string }).name).toBe('Sau khi mở lại');
});

test('test_project_open_from_recent_after_restart_needs_no_dialog', async () => {
  // Arrange
  await createViaUi(launched.page, { name: 'Gần đây', aspect: '16:9', fps: 30 });
  const file = join(work, 'r.beto.json');
  await saveViaToolbar(launched, file);
  await closeAppKeepingData();
  launched = await relaunch(launched);
  // Act: click the recent entry (main trusts it because main stored it)
  await startDialog(launched.page).getByRole('button', { name: /Gần đây/ }).first().click();
  // Assert
  await expect(launched.page.getByTestId('project-status')).toHaveText('Gần đây');
});

/** Closes the running app but keeps its data folders for relaunch(). */
async function closeAppKeepingData(): Promise<void> {
  await launched.app.close();
}
