// AC-041: a recent project whose file was deleted is marked "not found", cannot be opened, and can be removed.
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { makeProject } from '../../support/project-builder';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { disposeApp, getProject, loadProject, relaunch, startDialog } from './project-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

/** The list item of one project, picked by its name span only: the item's text also holds the file path, whose random
 * temp-dir suffix can contain "ba" or "hai" (flake: a substring match took the wrong item). */
const itemNamed = (start: Locator, name: string): Locator => start.getByRole('listitem').filter({ has: start.page().locator('.project-recent-name', { hasText: new RegExp(`^${name}$`) }) });

test('test_recentScreen_3_projects_one_deleted_marked_not_found_and_removable', async () => runRecentScenario());

test('test_recentScreen_temp_path_containing_other_item_names_does_not_confuse_the_item_lookup', async () => {
  // Arrange: every file path of the run now contains "ba" and "hai" (what a random mkdtemp suffix does now and then)
  const base = mkdtempSync(join(tmpdir(), 'ba-hai-'));
  const previous = process.env.TMPDIR;
  await disposeApp(launched);
  process.env.TMPDIR = base;
  try {
    launched = await launchApp();
  } finally {
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
  }
  expect(launched.userDataDir).toMatch(/ba-hai-/i);
  // Act + Assert
  try {
    await runRecentScenario();
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

async function runRecentScenario(): Promise<void> {
  // Arrange: save three projects through main (dialog:saveProject -> project:save), delete the middle file
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  const files: string[] = [];
  for (const name of ['Một', 'Hai', 'Ba']) {
    const filePath = join(work, `${name}.beto.json`);
    files.push(filePath);
    await loadProject(launched.page, makeProject({ name }));
    await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath });
    const saved = await launched.page.evaluate(async () => {
      const picked = await window.api.invoke('dialog:saveProject', { suggestedName: 'x' });
      const project = window.__betoTest?.getProject?.();
      if (!picked.ok || picked.data.path === null) return picked;
      return window.api.invoke('project:save', { path: picked.data.path, project: project as never });
    });
    expect(saved).toMatchObject({ ok: true });
  }
  rmSync(files[1] ?? '');
  await launched.app.close();
  // Act: restart, look at the start screen
  launched = await relaunch(launched);
  const start = startDialog(launched.page);
  await expect(start.getByRole('listitem')).toHaveCount(3);
  // Assert: only the deleted one is flagged and cannot be opened
  const deleted = itemNamed(start, 'Hai');
  await expect(deleted.getByText('Không tìm thấy')).toBeVisible();
  await expect(deleted.getByRole('button', { name: /Hai/ }).first()).toBeDisabled();
  await expect(itemNamed(start, 'Ba').getByText('Không tìm thấy')).toHaveCount(0);
  // ... and removable: the list shrinks and stays shrunk after another restart
  await deleted.getByRole('button', { name: /^Xoá Hai/ }).click();
  await expect(start.getByRole('listitem')).toHaveCount(2);
  await launched.app.close();
  launched = await relaunch(launched);
  await expect(startDialog(launched.page).getByRole('listitem')).toHaveCount(2);
  expect(await getProject(launched.page)).toBeNull();
}
