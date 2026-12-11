// Relink dialog in the real app. AC-005: open a project whose media moved, pick the folder, everything is relinked and the
// next open has no missing media. AC-006: a file that is not the original needs a second confirmation. Dialogs are stubbed
// (stubDialog); the stub for showOpenDialog serves "Mở", "Chọn file" and "Tìm trong thư mục", which use that one Electron call.
import { statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath } from '../support/media-import';
import { disposeApp, getProject, toolbarButton } from '../project/project-helpers';
import { itemNamed, relinkDialog, reopenViaToolbar, saveProjectAndMoveMedia } from './relink-helpers';

const FIVE = ['beepflash-1080p30-30s.mp4', 'coded-1080p30-h264-10s.mp4', 'coded-1080p60-h264-10s.mp4', 'sine-1khz-10s.wav', 'audio-only-30s.m4a'];
let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched)); // the project is dirty after a relink: closing would wait for the close guard

test('test_relinkDialog_pick_folder_relinks_5_assets', { tag: '@media' }, async () => {
  // Arrange: AC-005. A saved project with 5 assets whose files then moved (and were renamed) under one folder
  const { page } = launched;
  const moved = await saveProjectAndMoveMedia(launched, FIVE);
  // Act: reopen => the dialog lists all 5, the user picks the folder
  await reopenViaToolbar(launched, moved.projectPath);
  const dialog = relinkDialog(page);
  await expect(dialog).toBeVisible();
  for (const name of FIVE) await expect(itemNamed(dialog, name)).toHaveCount(1);
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [moved.movedDir] });
  await dialog.getByRole('button', { name: 'Tìm trong thư mục', exact: true }).click();
  // Assert: the dialog closes by itself (nothing missing), every asset kept its id and points at its moved file
  await expect(dialog).toHaveCount(0);
  const project = await getProject(page);
  expect(project?.assets.map((a) => a.id)).toEqual(moved.ids);
  expect(project?.assets.map((a) => a.originalPath)).toEqual(FIVE.map((n) => moved.movedTo.get(n)));
  // Act: save and open again
  await toolbarButton(page, 'Lưu').click();
  await expect(page.getByTestId('project-status')).not.toContainText('chưa lưu');
  await reopenViaToolbar(launched, moved.projectPath);
  // Assert: AC-005, the reopened project has no missing media, so no dialog
  await expect(page.getByTestId('project-status')).toHaveText('relink e2e');
  await expect(relinkDialog(page)).toHaveCount(0);
});

test('test_relinkDialog_pick_file_that_matches_relinks_without_a_warning', { tag: '@media' }, async () => {
  // Arrange: one asset, its moved file is the right one
  const { page } = launched;
  const name = FIVE[1] ?? '';
  const moved = await saveProjectAndMoveMedia(launched, [name]);
  await reopenViaToolbar(launched, moved.projectPath);
  const dialog = relinkDialog(page);
  await expect(itemNamed(dialog, name)).toHaveCount(1);
  // Act
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [moved.movedTo.get(name) ?? ''] });
  await itemNamed(dialog, name).getByRole('button', { name: 'Chọn file', exact: true }).click();
  // Assert
  await expect(dialog).toHaveCount(0);
  expect((await getProject(page))?.assets[0]).toMatchObject({ id: moved.ids[0], originalPath: moved.movedTo.get(name) });
});

test('test_relinkDialog_mismatch_requires_second_confirmation', { tag: '@media' }, async () => {
  // Arrange: AC-006. One asset (the 30 fps clip); the user picks a different video (the 60 fps clip) for it
  const { page } = launched;
  const name = FIVE[1] ?? '';
  const other = fixturePath(FIVE[2] ?? '');
  const moved = await saveProjectAndMoveMedia(launched, [name]);
  await reopenViaToolbar(launched, moved.projectPath);
  const dialog = relinkDialog(page);
  const item = itemNamed(dialog, name);
  await expect(item).toHaveCount(1);
  const before = (await getProject(page))?.assets[0];
  // Act: first confirmation (picking the file)
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [other] });
  await item.getByRole('button', { name: 'Chọn file', exact: true }).click();
  // Assert: a warning, the asset is still missing and the project data did not change
  await expect(item.getByRole('alert')).toContainText('không khớp');
  await expect(dialog).toBeVisible();
  expect((await getProject(page))?.assets[0]).toEqual(before);
  // Act: second confirmation
  await item.getByRole('button', { name: 'Vẫn dùng file này', exact: true }).click();
  // Assert: relinked to the other file, same asset id, fingerprint of the file that is really there
  await expect(dialog).toHaveCount(0);
  const after = (await getProject(page))?.assets[0];
  expect(after).toMatchObject({ id: moved.ids[0], originalPath: other });
  expect(after?.fingerprint.sizeBytes).toBe(statSync(other).size);
  expect(after?.fingerprint.sizeBytes).not.toBe(before?.fingerprint.sizeBytes);
  // Act: Undo (relink is an edit)
  await toolbarButton(page, 'Hoàn tác').click();
  // Assert: the old paths and fingerprint are back
  expect((await getProject(page))?.assets[0]).toEqual(before);
});

test('test_relinkDialog_mismatch_can_be_cancelled_and_later_closes_the_dialog', { tag: '@media' }, async () => {
  // Arrange
  const { page } = launched;
  const name = FIVE[1] ?? '';
  const moved = await saveProjectAndMoveMedia(launched, [name]);
  await reopenViaToolbar(launched, moved.projectPath);
  const dialog = relinkDialog(page);
  const item = itemNamed(dialog, name);
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [fixturePath(FIVE[2] ?? '')] });
  await item.getByRole('button', { name: 'Chọn file', exact: true }).click();
  await expect(item.getByRole('alert')).toBeVisible();
  // Act: "Huỷ" on the warning, then "Để sau"
  await item.getByRole('button', { name: 'Huỷ', exact: true }).click();
  // Assert: no warning, nothing changed
  await expect(item.getByRole('alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Để sau', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await getProject(page))?.assets[0]?.originalPath).not.toBe(fixturePath(FIVE[2] ?? ''));
  // Assert: the status bar still offers to relink
  await page.getByRole('button', { name: /Còn 1 media thiếu/ }).click();
  await expect(dialog).toBeVisible();
});
