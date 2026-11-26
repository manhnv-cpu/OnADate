// Fix round 2 (security audit P03 + re-review): S-01, S-02, S-03, S-05, R4. Named after the finding.
import { existsSync, mkdirSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { listRecovery, writeAutosave } from '../../../../src/main/project/autosave-service';
import { createProjectCommands } from '../../../../src/main/project/project-commands';
import { log } from '../../../../src/main/logging/logger';
import { createPathGuard } from '../../../../src/main/security/path-guard';
import { makeAsset, makeProject } from '../../../support/project-builder';
import { memoryRecent, paths, setup, useTempDirs, writeProject } from './command-fixtures';

useTempDirs();

describe('S-01 a folder grant is not an exact project grant', () => {
  it('test_projectCommands_open_project_reachable_only_through_a_folder_grant_is_denied_and_not_remembered_S01', async () => {
    // Arrange: the user picked a folder (relink search); a project the user never opened sits inside it
    const { guard, recent, commands } = setup();
    const other = writeProject('other-client.beto.json', makeProject({ name: 'client B' }));
    guard.allowReadDirectory(paths.dir);
    expect(guard.resolveAllowed(other, 'read')).toBe(other); // readable through the folder
    // Act
    const opened = await commands.open({ path: other });
    // Assert: no write grant, no recent entry, so it cannot be overwritten or trusted after a restart
    expect(opened).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(guard.resolveAllowed(other, 'write')).toBeNull();
    expect(recent.added).toEqual([]);
  });

  it('test_projectCommands_open_folder_granted_project_that_main_remembers_still_opens_S01', async () => {
    const file = writeProject('known.beto.json');
    const { guard, commands } = setup([file]);
    guard.allowReadDirectory(paths.dir);
    expect((await commands.open({ path: file })).ok).toBe(true);
    expect(guard.resolveAllowed(file, 'write')).toBe(file);
  });
});

describe('S-05 autosave stamps only exact file grants', () => {
  it('test_projectCommands_autosave_does_not_stamp_media_readable_only_through_a_folder_grant_S05', async () => {
    // Arrange: the media is reachable through a relink folder, never picked as a file
    const { guard, commands } = setup();
    const viaFolder = join(paths.dir, 'private.mov');
    writeFileSync(viaFolder, 'x');
    guard.allowReadDirectory(paths.dir);
    const project = makeProject({ assets: [makeAsset({ originalPath: viaFolder })] });
    // Act: autosave, session ends (clearGrants), recover
    await commands.autosave({ project, originalPath: null });
    guard.clearGrants();
    const recovered = await commands.recover({ projectId: project.id });
    // Assert
    expect(recovered.ok && recovered.data.missingAssetIds).toEqual([project.assets[0]?.id]);
    expect(guard.resolveAllowed(viaFolder, 'read')).toBeNull();
  });
});

describe('S-02 autosave size and count caps at write time', () => {
  it('test_autosave_record_over_the_size_cap_is_refused_and_nothing_is_written_S02', async () => {
    const project = makeProject({ name: 'x'.repeat(2000) });
    const written = await writeAutosave(paths.autosaveDir, project, null, [], { maxBytes: 1000 });
    expect(written).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(readdirSync(paths.autosaveDir)).toEqual([]);
  });

  it('test_autosave_record_under_the_size_cap_is_written_S02', async () => {
    const written = await writeAutosave(paths.autosaveDir, makeProject(), null, [], { maxBytes: 100_000 });
    expect(written.ok).toBe(true);
  });

  it('test_autosave_new_project_when_50_records_exist_evicts_the_oldest_at_write_time_S02', async () => {
    // Arrange: 50 records, i = 0 oldest
    const now = Date.now();
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) {
      const p = makeProject();
      ids.push(p.id);
      await writeAutosave(paths.autosaveDir, p, null);
      const t = new Date(now - (50 - i) * 1000);
      utimesSync(join(paths.autosaveDir, `${p.id}.json`), t, t);
    }
    // Act
    const fresh = makeProject();
    const written = await writeAutosave(paths.autosaveDir, fresh, null);
    // Assert: still 50 files, the oldest went, the new one is there; rewriting an existing id evicts nothing
    expect(written.ok).toBe(true);
    const files = readdirSync(paths.autosaveDir).filter((n) => n.endsWith('.json'));
    expect(files).toHaveLength(50);
    expect(existsSync(join(paths.autosaveDir, `${ids[0]}.json`))).toBe(false);
    expect(existsSync(join(paths.autosaveDir, `${fresh.id}.json`))).toBe(true);
    await writeAutosave(paths.autosaveDir, fresh, null);
    expect(readdirSync(paths.autosaveDir).filter((n) => n.endsWith('.json'))).toHaveLength(50);
  });
});

describe('S-03 no path in the remaining log sites', () => {
  const leaky = (): Error => Object.assign(new Error("EACCES: permission denied, open '/Users/jane-doe/Library/recent-projects.json'"), { code: 'EACCES' });

  it('test_projectCommands_recent_add_failure_logs_errno_without_a_path_S03', async () => {
    // Arrange
    const guard = createPathGuard();
    const file = join(paths.dir, 'p.beto.json');
    guard.allowWrite(file);
    const recent = { ...memoryRecent(), add: async () => { throw leaky(); } };
    const commands = createProjectCommands({ guard, autosaveDir: paths.autosaveDir, recent });
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    // Act
    const saved = await commands.save({ path: file, project: makeProject() });
    // Assert
    expect(saved.ok).toBe(true);
    expect(warn).toHaveBeenCalledWith('recent list not updated', { reason: 'EACCES' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('jane-doe');
    warn.mockRestore();
  });

  it('test_projectCommands_autosave_not_removed_after_save_logs_errno_without_a_path_S03', async () => {
    // Arrange: a directory sits where the autosave record should be, so unlink fails with EPERM
    const { guard, commands } = setup();
    const file = join(paths.dir, 'p.beto.json');
    guard.allowWrite(file);
    const project = makeProject();
    mkdirSync(join(paths.autosaveDir, `${project.id}.json`));
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    // Act
    const saved = await commands.save({ path: file, project });
    // Assert
    expect(saved.ok).toBe(true);
    const call = warn.mock.calls.find((c) => c[0] === 'autosave not removed after save');
    expect(call?.[1]).toMatchObject({ reason: expect.stringMatching(/^E[A-Z]+$/) });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(paths.dir);
    warn.mockRestore();
  });
});

describe('R4 the 30-day TTL is pinned by itself', () => {
  it('test_autosave_listRecovery_deletes_a_record_older_than_the_ttl_even_when_far_below_the_cap_R4', async () => {
    // Arrange: 3 records (cap 50 is irrelevant), one 40 days old, plus a foreign .json and a non-json file
    const now = Date.now();
    const fresh = [makeProject(), makeProject()];
    const old = makeProject();
    for (const p of [...fresh, old]) await writeAutosave(paths.autosaveDir, p, null);
    const oldTime = new Date(now - 40 * 24 * 3600 * 1000);
    utimesSync(join(paths.autosaveDir, `${old.id}.json`), oldTime, oldTime);
    writeFileSync(join(paths.autosaveDir, 'foreign.json'), '{"keep":true}');
    writeFileSync(join(paths.autosaveDir, 'notes.txt'), 'keep');
    // Act
    const listed = await listRecovery(paths.autosaveDir, { now });
    // Assert: only age decided
    expect(listed.map((i) => i.projectId).sort()).toEqual(fresh.map((p) => p.id).sort());
    expect(existsSync(join(paths.autosaveDir, `${old.id}.json`))).toBe(false);
    expect(readFileSync(join(paths.autosaveDir, 'foreign.json'), 'utf8')).toBe('{"keep":true}');
    expect(existsSync(join(paths.autosaveDir, 'notes.txt'))).toBe(true);
  });
});
