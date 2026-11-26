// Shared by the relink e2e specs: a saved project whose media files then move, reopened through the real "Mở" button.
import { copyFileSync, mkdirSync, realpathSync, renameSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures, loadBlankProject } from '../support/media-import';
import { getProject, saveViaToolbar, toolbarButton } from '../project/project-helpers';

export const relinkDialog = (page: Page): Locator => page.getByRole('dialog', { name: 'Liên kết lại media', exact: true });

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The list item whose asset name is EXACTLY `name` (a prefix of another name must not match). */
export const itemNamed = (dialog: Locator, name: string): Locator =>
  dialog.getByRole('listitem').filter({ has: dialog.page().locator('.relink-asset-name', { hasText: new RegExp(`^${escapeRegExp(name)}$`) }) });

export interface MovedProject {
  work: string;
  projectPath: string;
  /** Asset ids, in import order, as saved. */
  ids: string[];
  /** Folder that now holds the moved (and renamed) files. */
  movedDir: string;
  /** file name at import time -> where that file is now */
  movedTo: Map<string, string>;
}

/** Imports copies of `names` into a new project, saves it, then moves the copies into `moved/` under new names. */
export async function saveProjectAndMoveMedia(launched: LaunchedApp, names: string[]): Promise<MovedProject> {
  const { page } = launched;
  const work = join(realpathSync(launched.userDataDir), 'work');
  const orig = join(work, 'orig');
  mkdirSync(orig, { recursive: true });
  const originals = names.map((n) => join(orig, n));
  names.forEach((n, i) => copyFileSync(fixturePath(n), originals[i] ?? ''));
  await loadBlankProject(launched, 'relink e2e');
  await importFixtures(launched, originals); // absolute paths: fixturePath() of an absolute path is the path itself
  await expect(page.getByTestId('media-asset')).toHaveCount(names.length, { timeout: 30_000 });
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 }); // no ffmpeg still reading the files
  const projectPath = join(work, 'relink.beto.json');
  await saveViaToolbar(launched, projectPath);
  const ids = (await getProject(page))?.assets.map((a) => a.id) ?? [];
  const movedDir = join(work, 'moved');
  const movedTo = new Map<string, string>();
  names.forEach((n, i) => {
    const target = join(movedDir, `sub-${i % 2}`, `renamed-${i}${extname(n)}`);
    mkdirSync(join(movedDir, `sub-${i % 2}`), { recursive: true });
    renameSync(originals[i] ?? '', target);
    movedTo.set(n, target);
  });
  return { work, projectPath, ids, movedDir, movedTo };
}

/** Opens `projectPath` through the toolbar "Mở" button (the open panel is stubbed). */
export async function reopenViaToolbar(launched: LaunchedApp, projectPath: string): Promise<void> {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [projectPath] });
  await toolbarButton(launched.page, 'Mở').click();
}
