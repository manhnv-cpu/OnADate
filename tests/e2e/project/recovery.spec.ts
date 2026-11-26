// AC-004: kill the app (SIGKILL) after an autosave; the next launch offers recovery and loses at most one autosave interval.
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { makeProject } from '../../support/project-builder';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi, disposeApp, getProject, lastAutosaveAt, loadProject, relaunch, renameProject, saveViaToolbar, startDialog, toolbarButton } from './project-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

test('test_app_sigkill_after_autosave_offers_recovery_loses_le_30s', async () => {
  // Arrange: a short interval keeps the test fast; the contract bound (<= 30 s) is asserted on the stored value
  const { page } = launched;
  const set = await page.evaluate(() => window.api.invoke('settings:set', { autosaveIntervalSec: 3 }));
  expect(set).toMatchObject({ ok: true });
  const settings = await page.evaluate(() => window.api.invoke('settings:get', {}));
  expect(settings.ok && settings.data.autosaveIntervalSec).toBeLessThanOrEqual(30);
  await loadProject(page, makeProject({ name: 'gốc' }));
  // Act: first edit -> wait for its autosave -> second edit -> SIGKILL before the next autosave
  const editedAt = Date.now();
  await renameProject(page, 'sửa lần một');
  await expect.poll(() => lastAutosaveAt(page), { timeout: 15_000 }).not.toBeNull();
  const autosavedAt = Date.now();
  await renameProject(page, 'sửa lần hai');
  launched.app.process().kill('SIGKILL');
  await launched.app.waitForEvent('close').catch(() => undefined);
  // Assert: the edit made before the autosave comes back; recovery was offered on the next launch
  expect(autosavedAt - editedAt).toBeLessThanOrEqual(30_000);
  launched = await relaunch(launched);
  const prompt = launched.page.getByRole('alertdialog', { name: 'Khôi phục dự án chưa lưu' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await expect.poll(async () => (await getProject(launched.page))?.name).toBe('sửa lần một');
  // the recovered project counts as unsaved (close guard / autosave) and the offer is gone
  await expect(launched.page.getByTestId('project-status')).toContainText('chưa lưu');
  await expect(prompt).toBeHidden();
});

test('test_recovery_discard_removes_the_offer_for_good', async () => {
  // Arrange: an autosave exists
  const { page } = launched;
  await page.evaluate(() => window.api.invoke('settings:set', { autosaveIntervalSec: 1 }));
  await loadProject(page, makeProject({ name: 'bỏ đi' }));
  await renameProject(page, 'đổi');
  await expect.poll(() => lastAutosaveAt(page), { timeout: 15_000 }).not.toBeNull();
  launched.app.process().kill('SIGKILL');
  await launched.app.waitForEvent('close').catch(() => undefined);
  launched = await relaunch(launched);
  const prompt = launched.page.getByRole('alertdialog', { name: 'Khôi phục dự án chưa lưu' });
  // Act
  await prompt.getByRole('button', { name: 'Bỏ', exact: true }).click();
  await expect(prompt).toBeHidden();
  // Assert: a fresh restart has nothing to recover
  await launched.app.close();
  launched = await relaunch(launched);
  await expect(launched.page.getByRole('dialog', { name: 'Màn hình bắt đầu' })).toBeVisible();
  await expect(launched.page.getByRole('alertdialog', { name: 'Khôi phục dự án chưa lưu' })).toHaveCount(0);
});

test('test_recovery_ctrl_s_on_a_project_whose_original_is_not_in_recent_asks_where_to_save', async () => {
  // Arrange: a saved project, forgotten by the recent list, edited and autosaved; then SIGKILL
  const { page } = launched;
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  const original = join(work, 'original.beto.json');
  await page.evaluate(() => window.api.invoke('settings:set', { autosaveIntervalSec: 1 }));
  await createViaUi(page, { name: 'Gốc', aspect: '16:9', fps: 30 });
  await saveViaToolbar(launched, original);
  const removed = await page.evaluate((p) => window.api.invoke('recent:remove', { path: p }), original);
  expect(removed).toMatchObject({ ok: true });
  await renameProject(page, 'Bản cứu');
  await expect.poll(() => lastAutosaveAt(page), { timeout: 15_000 }).not.toBeNull();
  launched.app.process().kill('SIGKILL');
  await launched.app.waitForEvent('close').catch(() => undefined);
  launched = await relaunch(launched);
  const prompt = launched.page.getByRole('alertdialog', { name: 'Khôi phục dự án chưa lưu' });
  await prompt.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await expect.poll(async () => (await getProject(launched.page))?.name).toBe('Bản cứu');
  expect(await startDialog(launched.page).count()).toBe(0);
  // Act: Ctrl+S has no write grant for `original` (main does not know it), so the app falls back to Save As
  const elsewhere = join(work, 'elsewhere.beto.json');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: elsewhere });
  await toolbarButton(launched.page, 'Lưu').click();
  // Assert: saved to the file the user chose, and the original was not touched
  await expect.poll(() => existsSync(elsewhere)).toBe(true);
  expect((JSON.parse(readFileSync(elsewhere, 'utf8')) as { name: string }).name).toBe('Bản cứu');
  expect((JSON.parse(readFileSync(original, 'utf8')) as { name: string }).name).toBe('Gốc');
});
