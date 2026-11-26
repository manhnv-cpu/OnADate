// Project extension `.beto.json` (owner-approved 2026-11-14). The macOS panel cannot filter multi-dot extensions, so the
// panel is asked for `json` and main enforces `.beto.json`; save targets keep the N-01 overwrite rule after any renaming.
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

const openProject = () => launched.page.evaluate(() => window.api.invoke('dialog:openProject', {}));
const saveProject = (suggestedName = 'p') => launched.page.evaluate((name) => window.api.invoke('dialog:saveProject', { suggestedName: name }), suggestedName);
const resolveAllowed = (p: string, mode: 'read' | 'write') => callMainHook(launched.app, 'resolveAllowed', p, mode);

/** Replaces a dialog method with a recorder that returns `result` and keeps the options object it was called with. */
async function recordDialog(method: 'showOpenDialog' | 'showSaveDialog', result: unknown): Promise<void> {
  await launched.app.evaluate(
    ({ dialog }, args) => {
      const calls: unknown[] = [];
      globalThis.__betoDialogCalls = { ...globalThis.__betoDialogCalls, [args.method]: calls };
      Object.assign(dialog, {
        [args.method]: async (...call: unknown[]) => {
          calls.push(call[call.length - 1]); // (window?, options)
          return args.result;
        },
      });
    },
    { method, result },
  );
}
const recorded = (method: string) => launched.app.evaluate((_e, m) => globalThis.__betoDialogCalls?.[m], method);

test('test_dialog_openProject_accepts_beto_json_with_read_grant_and_asks_the_panel_for_json', async () => {
  // Arrange
  const file = join(work, 'vlog.beto.json');
  writeFileSync(file, '{}');
  await recordDialog('showOpenDialog', { canceled: false, filePaths: [file] });
  // Act
  const result = await openProject();
  // Assert
  expect(result).toEqual({ ok: true, data: { path: file } });
  expect(await resolveAllowed(file, 'read')).toBe(file);
  expect(await recorded('showOpenDialog')).toMatchObject([{ filters: [{ extensions: ['json'] }] }]);
});

test('test_dialog_openProject_plain_json_is_refused_without_grant', async () => {
  // Arrange: the panel (filter `json`) lets any .json through, main must not
  const file = join(work, 'settings.json');
  writeFileSync(file, '{}');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
  // Act + Assert
  expect(await openProject()).toEqual({ ok: true, data: { path: null } });
  expect(await resolveAllowed(file, 'read')).toBeNull();
});

test('test_dialog_openProject_cancelled_returns_null', async () => {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: true, filePaths: [] });
  expect(await openProject()).toEqual({ ok: true, data: { path: null } });
});

test('test_dialog_saveProject_suggested_name_ends_with_beto_json_and_panel_filter_is_json', async () => {
  // Arrange
  await recordDialog('showSaveDialog', { canceled: true });
  // Act
  for (const name of ['My vlog', 'My vlog.json', 'My vlog.beto.json']) await saveProject(name);
  // Assert
  const calls = (await recorded('showSaveDialog')) as { defaultPath: string; filters: { extensions: string[] }[] }[];
  expect(calls.map((c) => c.defaultPath)).toEqual(['My vlog.beto.json', 'My vlog.beto.json', 'My vlog.beto.json']);
  expect(calls.every((c) => c.filters[0]?.extensions.join() === 'json')).toBe(true);
});

test('test_dialog_saveProject_bare_name_gets_beto_json_and_an_exact_write_grant', async () => {
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'vlog') });
  expect(await saveProject()).toEqual({ ok: true, data: { path: join(work, 'vlog.beto.json') } });
  expect(await resolveAllowed(join(work, 'vlog.beto.json'), 'write')).toBe(join(work, 'vlog.beto.json'));
  expect(await resolveAllowed(join(work, 'vlog.json'), 'write')).toBeNull();
});

test('test_dialog_saveProject_panel_added_json_becomes_beto_json_and_leaves_the_plain_json_alone', async () => {
  // Arrange: macOS appends ".json" to a bare name when the filter is json; an unrelated vlog.json exists
  writeFileSync(join(work, 'vlog.json'), 'unrelated');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'vlog.json') });
  // Act
  const result = await saveProject();
  // Assert
  expect(result).toEqual({ ok: true, data: { path: join(work, 'vlog.beto.json') } });
  expect(await resolveAllowed(join(work, 'vlog.json'), 'write')).toBeNull();
});

test('test_dialog_saveProject_renamed_target_hitting_an_existing_beto_json_is_refused_without_grant', async () => {
  // Arrange: the panel confirmed "vlog.json", never "vlog.beto.json" (N-01)
  writeFileSync(join(work, 'vlog.beto.json'), 'precious');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'vlog.json') });
  // Act + Assert
  expect(await saveProject()).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'exists' } } });
  expect(await resolveAllowed(join(work, 'vlog.beto.json'), 'write')).toBeNull();
});

test('test_dialog_saveProject_panel_confirmed_existing_beto_json_is_granted', async () => {
  writeFileSync(join(work, 'vlog.beto.json'), 'old');
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'vlog.beto.json') });
  expect(await saveProject()).toEqual({ ok: true, data: { path: join(work, 'vlog.beto.json') } });
});

test('test_dialog_openProject_symlink_to_non_project_is_refused_without_grant', async () => {
  // Arrange: the panel returns the link, whose name looks right; the target is something else
  const target = join(work, 'secret.txt');
  writeFileSync(target, 'x');
  symlinkSync(target, join(work, 'evil.beto.json'));
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [join(work, 'evil.beto.json')] });
  // Act + Assert
  expect(await openProject()).toEqual({ ok: true, data: { path: null } });
  expect(await resolveAllowed(target, 'read')).toBeNull();
  expect(await resolveAllowed(join(work, 'evil.beto.json'), 'read')).toBeNull();
});

test('test_dialog_openProject_symlink_to_a_real_beto_json_is_accepted_and_returns_the_canonical_path', async () => {
  const real = join(work, 'real.beto.json');
  writeFileSync(real, '{}');
  symlinkSync(real, join(work, 'alias.beto.json'));
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [join(work, 'alias.beto.json')] });
  expect(await openProject()).toEqual({ ok: true, data: { path: real } });
  expect(await resolveAllowed(real, 'read')).toBe(real);
});

test('test_dialog_saveProject_link_named_beto_json_pointing_at_an_imported_media_file_is_refused', async () => {
  // Arrange: clip.mp4 was imported (read grant); the panel confirmed Replace for the link name only
  const clip = join(work, 'clip.mp4');
  writeFileSync(clip, 'input');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [clip] });
  await launched.page.evaluate(() => window.api.invoke('dialog:openMedia', { multi: true }));
  symlinkSync(clip, join(work, 'proj.beto.json'));
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'proj.beto.json') });
  // Act
  const result = await saveProject();
  // Assert
  expect(result).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'extension-mismatch' } } });
  expect(await resolveAllowed(clip, 'write')).toBeNull();
});

test('test_dialog_saveProject_link_named_beto_json_pointing_at_a_non_project_file_is_refused_without_grant', async () => {
  // Arrange: not an imported input, just a file the user did not mean to overwrite
  const notes = join(work, 'notes.txt');
  writeFileSync(notes, 'precious');
  symlinkSync(notes, join(work, 'x.beto.json'));
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(work, 'x.beto.json') });
  // Act
  const result = await saveProject();
  // Assert
  expect(result).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'extension-mismatch' } } });
  expect(await resolveAllowed(notes, 'write')).toBeNull();
});
