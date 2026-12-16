// Security rules of the project channels, through the real IPC (phase 03 Security Considerations, M9, N-01).
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CURRENT_SCHEMA_VERSION } from '../../../src/shared/project/project-types';
import { makeProject } from '../../support/project-builder';
import { callMainHook, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { disposeApp } from './project-helpers';

let launched: LaunchedApp;
let work: string;
test.beforeEach(async () => {
  launched = await launchApp();
  work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
});
test.afterEach(async () => disposeApp(launched));

const open = (path: string) => launched.page.evaluate((p) => window.api.invoke('project:open', { path: p }), path);
const save = (path: string, name: string) =>
  launched.page.evaluate(([p, n]) => window.api.invoke('project:save', { path: p as string, project: { ...(JSON.parse(n as string) as object) } as never }), [path, JSON.stringify(makeProject({ name }))]);

test('test_project_open_path_never_granted_nor_in_recent_is_denied', async () => {
  // Arrange: a valid project file the renderer names without any dialog
  const file = join(work, 'secret.beto.json');
  writeFileSync(file, JSON.stringify(makeProject()));
  // Act + Assert
  expect(await open(file)).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  expect(await callMainHook(launched.app, 'resolveAllowed', file, 'read')).toBeNull();
});

test('test_project_save_to_a_path_without_write_grant_is_denied_and_creates_nothing', async () => {
  const file = join(work, 'new.beto.json');
  expect(await save(file, 'x')).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  expect(await launched.page.evaluate(() => window.api.invoke('recent:list', {}))).toEqual({ ok: true, data: [] });
});

test('test_project_open_after_dialog_pick_grants_write_on_exactly_that_file_M9', async () => {
  // Arrange: dialog:openProject = read grant only
  const file = join(work, 'p.beto.json');
  const other = join(work, 'other.beto.json');
  writeFileSync(file, JSON.stringify(makeProject({ name: 'cũ' })));
  writeFileSync(other, JSON.stringify(makeProject({ name: 'khác' })));
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
  const picked = await launched.page.evaluate(() => window.api.invoke('dialog:openProject', {}));
  expect(picked).toEqual({ ok: true, data: { path: file } });
  expect(await callMainHook(launched.app, 'resolveAllowed', file, 'write')).toBeNull();
  // Act
  expect(await open(file)).toMatchObject({ ok: true });
  // Assert
  expect(await callMainHook(launched.app, 'resolveAllowed', file, 'write')).toBe(file);
  expect(await callMainHook(launched.app, 'resolveAllowed', other, 'write')).toBeNull();
  expect(await save(file, 'mới')).toMatchObject({ ok: true });
  expect((JSON.parse(readFileSync(file, 'utf8')) as { name: string }).name).toBe('mới');
  expect(await save(other, 'mới')).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
});

test('test_project_open_plain_json_is_refused_even_after_a_dialog_pick', async () => {
  // Arrange: contract v2: the open dialog only grants `.beto.json`
  const file = join(work, 'p.json');
  writeFileSync(file, JSON.stringify(makeProject()));
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
  const picked = await launched.page.evaluate(() => window.api.invoke('dialog:openProject', {}));
  expect(picked).toEqual({ ok: true, data: { path: null } });
  expect(await open(file)).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
});

test('test_project_open_newer_schema_is_refused_and_gets_no_write_grant', async () => {
  const file = join(work, 'future.beto.json');
  const bytes = JSON.stringify({ ...makeProject(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
  writeFileSync(file, bytes);
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
  await launched.page.evaluate(() => window.api.invoke('dialog:openProject', {}));
  expect(await open(file)).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_UNSUPPORTED' } });
  expect(await callMainHook(launched.app, 'resolveAllowed', file, 'write')).toBeNull();
  expect(readFileSync(file, 'utf8')).toBe(bytes);
});
