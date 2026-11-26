// T-021 (audit S-02): dialog:saveExport refuses an export target that is the same file as an imported source, however it is
// spelled (case variant, hard link) and whichever order the grants were made in. Real main process, stubbed OS panels.
import { linkSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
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
const saveExport = () => launched.page.evaluate(() => window.api.invoke('dialog:saveExport', { suggestedName: 'out', ext: 'mp4' }));
const importFile = async (path: string) => {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [path] });
  await openMedia();
};
const exportTo = async (path: string) => {
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: path });
  return saveExport();
};
const refusedAsInput = { ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } } };

test('test_dialog_saveExport_hard_link_of_imported_source_is_refused_without_write_grant', async () => {
  // Arrange
  const source = join(work, 'source.mp4');
  writeFileSync(source, 'input');
  linkSync(source, join(work, 'hard.mp4'));
  await importFile(source);
  // Act
  const result = await exportTo(join(work, 'hard.mp4'));
  // Assert
  expect(result).toMatchObject(refusedAsInput);
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'hard.mp4'), 'write')).toBeNull();
});

test('test_dialog_saveExport_case_variant_of_imported_source_is_refused_without_write_grant', async () => {
  // Arrange: APFS is case-insensitive, so CLIP.MP4 is the imported clip.mp4
  const source = join(work, 'clip.mp4');
  writeFileSync(source, 'input');
  await importFile(source);
  // Act
  const result = await exportTo(join(work, 'CLIP.MP4'));
  // Assert
  expect(result).toMatchObject(refusedAsInput);
  expect(await callMainHook(launched.app, 'resolveAllowed', join(work, 'CLIP.MP4'), 'write')).toBeNull();
  expect(await callMainHook(launched.app, 'resolveAllowed', source, 'write')).toBeNull();
});

test('test_dialog_saveExport_nfc_spelling_of_nfd_imported_source_is_refused_without_write_grant', async () => {
  const source = join(work, 'cafe\u0301.mp4');
  writeFileSync(source, 'input');
  await importFile(source);
  const result = await exportTo(join(work, 'caf\u00e9.mp4'));
  expect(result).toMatchObject(refusedAsInput);
});

test('test_dialog_saveExport_export_target_imported_afterwards_is_refused_on_the_next_dialog_but_keeps_its_earlier_grant', async () => {
  // Arrange: export to out.mp4 (write grant), then import out.mp4 (read grant): S-03 ordering
  const out = join(work, 'out.mp4');
  writeFileSync(out, 'old');
  expect(await exportTo(out)).toEqual({ ok: true, data: { path: out } });
  await importFile(out);
  // Act: a second dialog on the same file is now an input
  const again = await exportTo(out);
  // Assert: refused; the earlier grant is untouched, so P08 must re-check identity at export:start
  expect(again).toMatchObject(refusedAsInput);
  expect(await callMainHook(launched.app, 'resolveAllowed', out, 'write')).toBe(out);
});

test('test_dialog_saveExport_unrelated_new_name_next_to_imported_source_is_still_granted', async () => {
  const source = join(work, 'source.mp4');
  writeFileSync(source, 'input');
  await importFile(source);
  expect(await exportTo(join(work, 'fresh.mp4'))).toEqual({ ok: true, data: { path: join(work, 'fresh.mp4') } });
});
