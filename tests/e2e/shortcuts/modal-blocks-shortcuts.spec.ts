// T-070 (finding M-1 of the 13a review): global shortcuts must not reach the timeline, transport or project actions while a modal
// dialog (About, Export, Relink) is open, and must work again once it is closed. The project is edited, selected and the playhead
// is inside a clip, so a leaked Delete / S / Cmd+Z would change the clip list, the name or the undo stack.
import { copyFileSync, mkdirSync, realpathSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import type { ProjectV1 } from '../../../src/shared/project/project-types';
import { fixturePath, importFixtures, loadBlankProject } from '../support/media-import';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { relinkDialog, reopenViaToolbar } from '../relink/relink-helpers';
import { saveViaToolbar, startDialog } from '../project/project-helpers';
import { dispose, hook, itemLocator, makeScene, openProject, seekRulerTo } from '../timeline/timeline-helpers';

const MEDIA = 'coded-1080p30-h264-10s.mp4';
const MODAL = '[aria-modal="true"]';
// Every shortcut of the four key hooks: timeline edit keys, project keys, transport keys.
const KEYS = ['Delete', 'Backspace', 's', 'Meta+z', 'Meta+Shift+z', 'Meta+s', 'Meta+Shift+s', 'Meta+o', 'Meta+n', 'ArrowRight', 'ArrowLeft'];

let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => dispose(launched)); // the project is dirty: closing would wait for the close guard

interface ProjectState {
  project: ProjectV1 | null;
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
  selection: unknown;
}
/** Everything a leaked shortcut could change: the clip list, name, undo/redo stack, dirty flag, selection, playhead. */
async function observe(page: Page): Promise<string> {
  const s = await hook<ProjectState>(page, 'getProjectState');
  const playback = await hook<{ playheadUs: number; isPlaying: boolean }>(page, 'getPlaybackState');
  return JSON.stringify({ name: s.project?.name, clips: s.project?.clips.map((c) => c.id), canUndo: s.canUndo, canRedo: s.canRedo, dirty: s.dirty, selection: s.selection, playhead: playback.playheadUs, playing: playback.isPlaying });
}
const clipCount = async (page: Page): Promise<number> => (await hook<ProjectState>(page, 'getProjectState')).project?.clips.length ?? -1;

/** Replaces the native open/save panels with ones that only count how often they were asked for. */
async function countNativeDialogs(l: LaunchedApp): Promise<void> {
  await l.app.evaluate(({ dialog }) => {
    Reflect.set(globalThis, '__dialogCalls', 0);
    const stub = async () => {
      Reflect.set(globalThis, '__dialogCalls', Number(Reflect.get(globalThis, '__dialogCalls')) + 1);
      return { canceled: true, filePaths: [] as string[] };
    };
    Object.assign(dialog, { showOpenDialog: stub, showSaveDialog: stub });
  });
}
const nativeDialogCalls = async (l: LaunchedApp): Promise<number> => Number(await l.app.evaluate(() => Reflect.get(globalThis, '__dialogCalls')));

/** Selects clip A, puts the playhead 2 s in (inside A) and makes one undoable edit, with no modal in the way. */
async function prepareEdits(page: Page, clipAId: string): Promise<void> {
  await itemLocator(page, clipAId).click({ position: { x: 60, y: 20 } });
  await seekRulerTo(page, 2);
  await hook(page, 'renameProject', 'edited');
}

async function openAbout(page: Page): Promise<void> {
  await page.locator('section.about').getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Giới thiệu BETO' })).toBeVisible();
}
async function openExport(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Xuất video' }).click();
  await expect(page.getByTestId('export-dialog')).toBeVisible();
}

/** A project with two clips on the timeline and no modal open. Returns the id of clip A. */
async function prepareScene(): Promise<string> {
  const scene = makeScene();
  await openProject(launched.page, scene.project);
  return scene.clipA.id;
}

/** A saved project with two clips of a real asset whose file then moved: reopening it shows the relink dialog. Returns the id of clip A. */
async function reopenWithMissingMedia(): Promise<string> {
  const { page } = launched;
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(join(work, 'orig'), { recursive: true });
  mkdirSync(join(work, 'moved'), { recursive: true });
  const original = join(work, 'orig', MEDIA);
  copyFileSync(fixturePath(MEDIA), original);
  await loadBlankProject(launched, 'shortcuts e2e');
  await importFixtures(launched, [original]);
  await expect(page.getByTestId('media-asset')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 });
  const asset = (await hook<ProjectState>(page, 'getProjectState')).project?.assets[0];
  if (!asset) throw new Error('fixture was not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clipA = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const clipB = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 10_000_000, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const project = makeProject({ name: 'shortcuts e2e', assets: [asset], tracks: [v1], clips: [clipA, clipB] });
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
  const projectPath = join(work, 'shortcuts.beto.json');
  await saveViaToolbar(launched, projectPath);
  renameSync(original, join(work, 'moved', 'renamed.mp4'));
  await reopenViaToolbar(launched, projectPath);
  await expect(relinkDialog(page)).toBeVisible();
  await page.keyboard.press('Escape'); // "Để sau": the dialog goes, so the clip can be selected; the status-bar button brings it back
  await expect(relinkDialog(page)).toHaveCount(0);
  return clipA.id;
}
async function openRelink(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Liên kết lại/ }).click();
  await expect(relinkDialog(page)).toBeVisible();
}

/** Each modal brings its own set-up: `prepare` loads a project (no modal in the way) and returns the id of clip A; `open` then raises the modal. */
const modals = [
  { name: 'about', open: openAbout, prepare: prepareScene, media: false },
  { name: 'export', open: openExport, prepare: prepareScene, media: false },
  { name: 'relink', open: openRelink, prepare: reopenWithMissingMedia, media: true },
];

for (const modal of modals) {
  test(`test_shortcuts_${modal.name}_dialog_open_keys_change_nothing_and_work_again_after_escape`, { tag: modal.media ? '@media' : [] }, async () => {
    // Arrange: a project with edits, a selected clip and the playhead inside it; the modal is open
    const { page } = launched;
    const clipAId = await modal.prepare();
    await expect(itemLocator(page, clipAId)).toBeVisible();
    await prepareEdits(page, clipAId);
    await countNativeDialogs(launched);
    await modal.open(page);
    const before = await observe(page);
    // Act: every shortcut, with focus wherever the dialog left it
    for (const key of KEYS) await page.keyboard.press(key);
    // Assert: nothing changed, no native panel was asked for, no second dialog opened on top
    expect(await observe(page)).toBe(before);
    expect(await nativeDialogCalls(launched)).toBe(0);
    await expect(page.locator(MODAL)).toHaveCount(1);
    // Act: Escape still closes the dialog
    await page.keyboard.press('Escape');
    await expect(page.locator(MODAL)).toHaveCount(0);
    // Assert: the shortcuts work again: Delete removes the selected clip, Cmd+Z brings it back, S splits it
    await page.keyboard.press('Delete');
    expect(await clipCount(page)).toBe(1);
    await page.keyboard.press('Meta+z');
    expect(await clipCount(page)).toBe(2);
    await itemLocator(page, clipAId).click({ position: { x: 60, y: 20 } });
    await page.keyboard.press('s');
    expect(await clipCount(page)).toBe(3);
  });
}

test('test_shortcuts_start_screen_cmd_n_still_opens_the_new_project_dialog', async () => {
  // Arrange: the start screen is aria-modal in markup but is not a dialog the user must dismiss first
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  // Act
  await page.keyboard.press('Meta+n');
  // Assert
  await expect(page.getByRole('dialog', { name: 'Dự án mới' })).toBeVisible();
});

test('test_shortcuts_start_screen_cmd_o_still_asks_for_the_native_open_panel', async () => {
  // Arrange: the native panels are counting stubs; nothing was asked for yet
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  await countNativeDialogs(launched);
  // Act
  await page.keyboard.press('Meta+o');
  // Assert: the open panel was requested (the stub answers "cancelled", so the start screen stays)
  await expect.poll(() => nativeDialogCalls(launched)).toBe(1);
  await expect(startDialog(page)).toBeVisible();
});
