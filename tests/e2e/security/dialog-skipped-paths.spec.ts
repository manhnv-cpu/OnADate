// Contract v2 (L9): dialog:openMedia and registerDroppedFiles report the paths they rejected in `skipped`, and never grant them.
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { callMainHook, closeApp, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

let launched: LaunchedApp;
let work: string;
test.beforeEach(async () => {
  launched = await launchApp();
  work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
});
test.afterEach(async () => closeApp(launched));

const openMedia = () => launched.page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
const read = (p: string) => callMainHook(launched.app, 'resolveAllowed', p, 'read');

test('test_dialog_openMedia_reports_wrong_extension_directory_and_missing_in_skipped_without_grants', async () => {
  // Arrange
  const clip = join(work, 'clip.mp4');
  writeFileSync(clip, 'x');
  writeFileSync(join(work, 'notes.mkv'), 'x');
  mkdirSync(join(work, 'folder.mp4'));
  const picked = [clip, join(work, 'notes.mkv'), join(work, 'folder.mp4'), join(work, 'gone.mp4')];
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: picked });
  // Act
  const result = await openMedia();
  // Assert
  expect(result).toEqual({ ok: true, data: { paths: [clip], skipped: picked.slice(1) } });
  for (const p of picked.slice(1)) expect(await read(p)).toBeNull();
  expect(await read(clip)).toBe(clip);
});

test('test_dialog_openMedia_symlink_to_a_non_media_file_is_skipped_and_its_target_is_not_granted', async () => {
  // Arrange: a media-looking name that points at something else
  const target = join(work, 'secret.txt');
  writeFileSync(target, 'x');
  symlinkSync(target, join(work, 'link.mp4'));
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [join(work, 'link.mp4')] });
  // Act
  const result = await openMedia();
  // Assert
  expect(result).toEqual({ ok: true, data: { paths: [], skipped: [join(work, 'link.mp4')] } });
  expect(await read(target)).toBeNull();
});

test('test_preload_registerDroppedFiles_reports_rejected_drops_in_skipped_and_grants_only_media', async () => {
  // Arrange: setInputFiles yields File objects that really live on disk, like a Finder drop does
  const clip = join(work, 'dropped.mp4');
  const notes = join(work, 'dropped.txt');
  writeFileSync(clip, 'x');
  writeFileSync(notes, 'x');
  await launched.page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.id = 'drop-probe';
    document.body.appendChild(input);
  });
  await launched.page.setInputFiles('#drop-probe', [clip, notes]);
  // Act
  const result = await launched.page.evaluate(() => window.api.registerDroppedFiles(Array.from((document.getElementById('drop-probe') as HTMLInputElement).files ?? [])));
  // Assert
  expect(result.ok).toBe(true);
  const data = result.ok ? result.data : { paths: [], skipped: [] };
  expect(data.paths.map((p) => realpathSync(p))).toEqual([clip]);
  expect(data.skipped.map((p) => realpathSync(p))).toEqual([notes]);
  expect(await read(clip)).toBe(clip);
  expect(await read(notes)).toBeNull();
});
