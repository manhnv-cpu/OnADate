// T-110 A6-1: the new-project dialog offers 4:3, 1:1 and 4:5 next to 16:9 and 9:16; the saved file holds the sizes of the aspect table.
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { createViaUi, disposeApp, saveViaToolbar, startDialog } from './project-helpers';

let launched: LaunchedApp;
let work: string;
test.beforeEach(async () => {
  launched = await launchApp();
  work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
});
test.afterEach(async () => disposeApp(launched));

interface Saved {
  schemaVersion: number;
  settings: { aspect: string; width: number; height: number; fps: number; sampleRate: number };
}
async function newSaveRead(aspect: '4:3' | '1:1' | '4:5', slug: string): Promise<Saved> {
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  await createViaUi(page, { name: `Khung ${aspect}`, aspect, fps: 30 });
  const file = join(work, `${slug}.beto.json`);
  await saveViaToolbar(launched, file);
  await expect(page.getByTestId('project-status')).toHaveText(`Khung ${aspect}`);
  return JSON.parse(readFileSync(file, 'utf8')) as Saved;
}

test('test_newProject_4x3_creates_1440x1080_project', async () => {
  // Arrange + Act
  const onDisk = await newSaveRead('4:3', 'quad');
  // Assert
  expect(onDisk.schemaVersion).toBe(3); // v3 since T-111
  expect(onDisk.settings).toEqual({ aspect: '4:3', width: 1440, height: 1080, fps: 30, sampleRate: 48000 });
});

test('test_newProject_1x1_creates_1080x1080_project', async () => {
  const onDisk = await newSaveRead('1:1', 'square');
  expect(onDisk.settings).toEqual({ aspect: '1:1', width: 1080, height: 1080, fps: 30, sampleRate: 48000 });
});

test('test_newProject_4x5_creates_1080x1350_project', async () => {
  const onDisk = await newSaveRead('4:5', 'portrait45');
  expect(onDisk.settings).toEqual({ aspect: '4:5', width: 1080, height: 1350, fps: 30, sampleRate: 48000 });
});

test('test_newProject_dialog_lists_the_five_aspects', async () => {
  // Arrange
  const { page } = launched;
  await startDialog(page).getByRole('button', { name: 'Tạo mới', exact: true }).click();
  // Act
  const dialog = page.getByRole('dialog', { name: 'Dự án mới' });
  const labels = await dialog.getByRole('radio', { name: /^\d+:\d+ \(/ }).evaluateAll((els) => els.map((el) => (el.closest('label')?.textContent ?? '').trim()));
  // Assert
  expect(labels).toEqual(['16:9 (ngang)', '9:16 (dọc)', '4:3 (ngang)', '1:1 (vuông)', '4:5 (dọc)']);
});
