import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discardAutosave, listRecovery, readAutosave, writeAutosave } from '../../../../src/main/project/autosave-service';
import { createProjectCommands } from '../../../../src/main/project/project-commands';
import { createPathGuard } from '../../../../src/main/security/path-guard';
import { makeProject } from '../../../support/project-builder';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';

let dir: string;
let autosaveDir: string;
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-autosave-')));
  autosaveDir = join(dir, 'autosave');
  rmSync(autosaveDir, { recursive: true, force: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('autosave', () => {
  it('test_autosave_write_then_listRecovery_returns_item', async () => {
    // Arrange
    const project = makeProject({ name: 'Đang làm' });
    // Act
    const written = await writeAutosave(autosaveDir, project, '/Users/x/p.beto.json');
    const listed = await listRecovery(autosaveDir);
    // Assert
    expect(written.ok).toBe(true);
    expect(listed).toEqual([{ projectId: project.id, originalPath: '/Users/x/p.beto.json', autosavePath: join(autosaveDir, `${project.id}.json`), savedAt: written.ok ? written.data.savedAt : '' }]);
    expect(readdirSync(autosaveDir)).toEqual([`${project.id}.json`]); // no .part left
  });

  it('test_autosave_second_write_replaces_the_first_for_the_same_project', async () => {
    const project = makeProject({ name: 'v1' });
    await writeAutosave(autosaveDir, project, null);
    await writeAutosave(autosaveDir, { ...project, name: 'v2' }, null);
    const record = await readAutosave(autosaveDir, project.id, { grant: (c) => c });
    expect(record.ok && record.data.project.name).toBe('v2');
    expect(await listRecovery(autosaveDir)).toHaveLength(1);
  });

  it('test_autosave_manual_save_discards_recovery', async () => {
    // Arrange: a project with an autosave, saved by hand through the command layer (the guard holds the save grant)
    const guard = createPathGuard();
    const target = join(dir, 'p.beto.json');
    guard.allowWrite(target);
    const commands = createProjectCommands({ guard, autosaveDir, recent: noRecent });
    const project = makeProject();
    await writeAutosave(autosaveDir, project, target);
    expect(await listRecovery(autosaveDir)).toHaveLength(1);
    // Act
    const saved = await commands.save({ path: target, project });
    // Assert
    expect(saved.ok).toBe(true);
    expect(await listRecovery(autosaveDir)).toEqual([]);
  });

  it('test_autosave_recover_runs_migration_chain', async () => {
    // Arrange: an autosave written by an older app (schemaVersion 0 inside the record)
    const project = makeProject({ name: 'Cũ' });
    await writeAutosave(autosaveDir, project, null);
    const file = join(autosaveDir, `${project.id}.json`);
    const record = JSON.parse(readFileSync(file, 'utf8')) as { project: Record<string, unknown> };
    record.project.schemaVersion = 0;
    writeFileSync(file, JSON.stringify(record));
    const registry = { 0: (d: Record<string, unknown>) => ({ ...d, name: `${String(d.name)} (migrated)` }), 1: (d: Record<string, unknown>) => d, 2: (d: Record<string, unknown>) => d };
    // Act
    const recovered = await readAutosave(autosaveDir, project.id, { grant: (c) => c, registry });
    // Assert
    expect(recovered.ok && recovered.data.project).toMatchObject({ schemaVersion: CURRENT_SCHEMA_VERSION, name: 'Cũ (migrated)' });
    expect(recovered.ok && recovered.data.migratedFrom).toBe(0);
  });

  it('test_autosave_recover_corrupt_record_returns_PROJECT_PARSE_ERROR', async () => {
    const project = makeProject();
    await writeAutosave(autosaveDir, project, null);
    writeFileSync(join(autosaveDir, `${project.id}.json`), '{ broken');
    expect(await readAutosave(autosaveDir, project.id, { grant: (c) => c })).toMatchObject({ ok: false, error: { code: 'PROJECT_PARSE_ERROR' } });
  });

  it('test_autosave_recover_unknown_id_returns_IO_PERMISSION_DENIED_not_found', async () => {
    expect(await readAutosave(autosaveDir, '00000000-0000-4000-8000-0000000000aa', { grant: (c) => c })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });

  it('test_autosave_listRecovery_skips_junk_and_sorts_newest_first', async () => {
    // Arrange: two real records, a corrupt one, a foreign file, and a record stored under another project's file name
    const a = makeProject();
    const b = makeProject();
    await writeAutosave(autosaveDir, a, null);
    await new Promise((r) => setTimeout(r, 5));
    await writeAutosave(autosaveDir, b, null);
    writeFileSync(join(autosaveDir, '00000000-0000-4000-8000-0000000000bb.json'), '{ broken');
    writeFileSync(join(autosaveDir, 'notes.txt'), 'hi');
    writeFileSync(join(autosaveDir, '00000000-0000-4000-8000-0000000000cc.json'), readFileSync(join(autosaveDir, `${a.id}.json`)));
    // Act
    const listed = await listRecovery(autosaveDir);
    // Assert
    expect(listed.map((i) => i.projectId)).toEqual([b.id, a.id]);
  });

  it('test_autosave_listRecovery_without_directory_returns_empty', async () => {
    expect(await listRecovery(join(dir, 'never-created'))).toEqual([]);
  });

  it('test_autosave_discard_removes_the_record_and_is_idempotent', async () => {
    const project = makeProject();
    await writeAutosave(autosaveDir, project, null);
    await discardAutosave(autosaveDir, project.id);
    await discardAutosave(autosaveDir, project.id);
    expect(existsSync(join(autosaveDir, `${project.id}.json`))).toBe(false);
  });

  it('test_autosave_project_id_that_is_a_path_is_rejected_nothing_written_outside', async () => {
    // Arrange: an id like `../x` must never reach a file name (the IPC schema says uuid; the service does not rely on it)
    const evil = makeProject({ id: '../../escape' });
    // Act
    const written = await writeAutosave(autosaveDir, evil, null);
    const discarded = await discardAutosave(autosaveDir, '../../escape');
    // Assert
    expect(written).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(discarded).toBeUndefined();
    expect(existsSync(join(dir, 'escape.json'))).toBe(false);
  });
});

const noRecent = { add: async () => undefined, has: async () => false };
