// project:open through the command layer: grants (M9), recent trust, extension rule, grant lifecycle.
import { readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeAsset, makeProject } from '../../../support/project-builder';
import { paths, setup, useTempDirs, writeProject } from './command-fixtures';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';

useTempDirs();

describe('projectCommands open', () => {
  it('test_projectCommands_open_dialog_picked_project_gets_write_grant_so_save_works_M9', async () => {
    // Arrange: dialog:openProject only gives a READ grant
    const { guard, commands } = setup();
    const file = writeProject('p.beto.json');
    guard.allowRead(file);
    expect(guard.resolveAllowed(file, 'write')).toBeNull();
    // Act
    const opened = await commands.open({ path: file });
    // Assert: Ctrl+S now works on exactly that file
    expect(opened.ok).toBe(true);
    expect(guard.resolveAllowed(file, 'write')).toBe(file);
    expect(guard.resolveAllowed(join(paths.dir, 'other.beto.json'), 'write')).toBeNull();
    const saved = await commands.save({ path: file, project: makeProject({ name: 'edited' }) });
    expect(saved.ok).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ name: 'edited' });
  });

  it('test_projectCommands_open_invalid_project_gets_no_write_grant_and_no_recent_entry', async () => {
    // Arrange: a newer-schema file picked in the dialog (read grant only)
    const { guard, recent, commands } = setup();
    const file = writeProject('new.beto.json', { ...makeProject(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 } as never);
    guard.allowRead(file);
    // Act
    const opened = await commands.open({ path: file });
    // Assert
    expect(opened).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_UNSUPPORTED' } });
    expect(guard.resolveAllowed(file, 'write')).toBeNull();
    expect(recent.added).toEqual([]);
  });

  it('test_projectCommands_open_path_without_any_grant_or_recent_entry_is_denied', async () => {
    const { commands } = setup();
    const file = writeProject('p.beto.json');
    expect(await commands.open({ path: file })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });

  it('test_projectCommands_open_from_recent_list_is_allowed_only_for_a_path_main_stored', async () => {
    // Arrange: main stored `a` in the recent list; `b` was never opened (a renderer could ask for any path)
    const a = writeProject('a.beto.json');
    const b = writeProject('b.beto.json');
    const { guard, commands } = setup([a]);
    // Act
    const openedA = await commands.open({ path: a });
    const openedB = await commands.open({ path: b });
    // Assert
    expect(openedA.ok).toBe(true);
    expect(guard.resolveAllowed(a, 'write')).toBe(a);
    expect(openedB).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(guard.resolveAllowed(b, 'read')).toBeNull();
  });

  it('test_projectCommands_open_recent_path_reached_through_a_symlink_is_granted_on_the_canonical_file_only', async () => {
    const a = writeProject('a.beto.json');
    symlinkSync(a, join(paths.dir, 'alias.beto.json'));
    const { guard, commands } = setup([a]);
    const opened = await commands.open({ path: join(paths.dir, 'alias.beto.json') });
    expect(opened.ok).toBe(true);
    expect(guard.resolveAllowed(a, 'write')).toBe(a);
  });

  it('test_projectCommands_open_plain_json_is_refused_even_with_a_read_grant', async () => {
    // Arrange: contract v2 - project:open never relaxes back to `.json`
    const { guard, commands } = setup();
    const file = writeProject('p.json');
    guard.allowRead(file);
    expect(await commands.open({ path: file })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(guard.resolveAllowed(file, 'write')).toBeNull();
  });

  it('test_projectCommands_open_clears_the_previous_projects_grants_then_grants_media_and_project', async () => {
    // Arrange: project A open with its media; then project B (that references its own media) is opened
    const { guard, commands } = setup();
    const mediaA = join(paths.dir, 'a.mp4');
    const mediaB = join(paths.dir, 'b.mp4');
    writeFileSync(mediaA, 'x');
    writeFileSync(mediaB, 'x');
    const fileA = writeProject('a.beto.json', makeProject({ assets: [makeAsset({ originalPath: mediaA })] }));
    const fileB = writeProject('b.beto.json', makeProject({ assets: [makeAsset({ originalPath: mediaB })] }));
    guard.allowRead(fileA);
    await commands.open({ path: fileA });
    expect(guard.resolveAllowed(mediaA, 'read')).toBe(mediaA);
    guard.allowRead(fileB);
    // Act
    await commands.open({ path: fileB });
    // Assert
    expect(guard.resolveAllowed(mediaA, 'read')).toBeNull();
    expect(guard.resolveAllowed(fileA, 'write')).toBeNull();
    expect(guard.resolveAllowed(mediaB, 'read')).toBe(mediaB);
    expect(guard.resolveAllowed(fileB, 'write')).toBe(fileB);
  });

  it('test_projectCommands_open_failure_keeps_the_current_projects_grants', async () => {
    const { guard, commands } = setup();
    const good = writeProject('good.beto.json');
    const bad = join(paths.dir, 'bad.beto.json');
    writeFileSync(bad, '{ nope');
    guard.allowRead(good);
    await commands.open({ path: good });
    guard.allowRead(bad);
    expect(await commands.open({ path: bad })).toMatchObject({ ok: false, error: { code: 'PROJECT_PARSE_ERROR' } });
    expect(guard.resolveAllowed(good, 'write')).toBe(good);
  });

  it('test_projectCommands_open_records_the_project_in_recent_with_its_canonical_path_and_name', async () => {
    const { guard, recent, commands } = setup();
    const file = writeProject('p.beto.json', makeProject({ name: 'Chuyến đi' }));
    guard.allowRead(file);
    await commands.open({ path: file });
    expect(recent.added).toEqual([{ path: file, name: 'Chuyến đi' }]);
  });
});

