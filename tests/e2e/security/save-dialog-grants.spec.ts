// Security re-audit N-01: a save/export dialog result only becomes a write grant when main can vouch for the final name.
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

const saveExport = () => launched.page.evaluate(() => window.api.invoke('dialog:saveExport', { suggestedName: 'out', ext: 'mp4' }));
const saveProject = () => launched.page.evaluate(() => window.api.invoke('dialog:saveProject', { suggestedName: 'p' }));

test('test_dialog_saveExport_appended_extension_hitting_existing_file_is_refused_without_grant', async () => {
  // Arrange: the panel confirmed "out", never "out.mp4"
  writeFileSync(join(work, 'out.mp4'), 'precious');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'out') });
  // Act
  const result = await saveExport();
  // Assert
  expect(result).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', retryable: false } });
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'out.mp4'), 'write')).toBeNull();
});

test('test_dialog_saveExport_new_name_gets_extension_and_exact_write_grant', async () => {
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'out') });
  const result = await saveExport();
  expect(result).toEqual({ ok: true, data: { path: join(work, 'out.mp4') } });
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'out.mp4'), 'write')).toBe(join(work, 'out.mp4'));
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'other.mp4'), 'write')).toBeNull();
});

test('test_dialog_saveExport_mp4_link_to_another_extension_is_refused_without_grant', async () => {
  // Arrange: out.mp4 is a link to a file that is not an mp4
  const notes = join(work, 'notes.txt');
  writeFileSync(notes, 'precious');
  symlinkSync(notes, join(work, 'out.mp4'));
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'out.mp4') });
  // Act
  const result = await saveExport();
  // Assert
  expect(result).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'extension-mismatch' } } });
  expect(await callMainHook(launched.app, 'resolveAllowed', notes, 'write')).toBeNull();
});

test('test_dialog_saveExport_panel_confirmed_existing_name_with_extension_is_granted', async () => {
  writeFileSync(join(work, 'out.mp4'), 'old');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'out.mp4') });
  expect(await saveExport()).toEqual({ ok: true, data: { path: join(work, 'out.mp4') } });
});

test('test_dialog_saveExport_target_equal_to_read_granted_input_is_refused', async () => {
  // Arrange: the user imported source.mp4, then picks it as the export target (and confirms the OS Replace prompt)
  const source = join(work, 'source.mp4');
  writeFileSync(source, 'input');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [source] });
  await launched.page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: source });
  // Act
  const result = await saveExport();
  // Assert
  expect(result).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } } });
  expect(await callMainHook(launched.app, 'resolveAllowed', source, 'write')).toBeNull();
  expect(await callMainHook(launched.app, 'resolveAllowed', source, 'read')).toBe(source);
});

test('test_dialog_saveProject_appended_extension_hitting_existing_file_is_refused', async () => {
  writeFileSync(join(work, 'p.beto.json'), '{}');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'p') });
  expect(await saveProject()).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS' } });
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'p.beto.json'), 'write')).toBeNull();
});

test('test_dialog_saveProject_may_overwrite_the_project_that_was_opened', async () => {
  // Saving back to the opened project file is the normal "Save" flow, so a read-granted project file is not an "input".
  const project = join(work, 'p.beto.json');
  writeFileSync(project, '{}');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [project] });
  await launched.page.evaluate(() => window.api.invoke('dialog:openProject', {}));
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: project });
  expect(await saveProject()).toEqual({ ok: true, data: { path: project } });
});

test('test_dialog_openMedia_drops_files_with_other_extensions_and_returns_only_media', async () => {
  const clip = join(work, 'clip.mp4');
  writeFileSync(clip, 'x');
  writeFileSync(join(work, 'notes.txt'), 'x');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [clip, join(work, 'notes.txt')] });
  const result = await launched.page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
  expect(result).toEqual({ ok: true, data: { paths: [clip], skipped: [join(work, 'notes.txt')] } });
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'notes.txt'), 'read')).toBeNull();
});
