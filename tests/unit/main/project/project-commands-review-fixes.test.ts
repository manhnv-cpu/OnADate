// Fix round 1 (code review P03): H1, M2, L1, L5. Named after the finding.
import { existsSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { listRecovery, writeAutosave } from '../../../../src/main/project/autosave-service';
import { createProjectCommands } from '../../../../src/main/project/project-commands';
import { log } from '../../../../src/main/logging/logger';
import { createPathGuard } from '../../../../src/main/security/path-guard';
import { makeAsset, makeProject } from '../../../support/project-builder';
import { memoryRecent, paths, setup, useTempDirs, writeProject } from './command-fixtures';

useTempDirs();

describe('H1 autosave -> recover cannot mint read grants', () => {
  it('test_projectCommands_recover_does_not_grant_media_the_renderer_named_in_an_autosave_H1', async () => {
    // Arrange: the reviewer's PoC. A private media file that was never picked in a dialog is named by the renderer.
    const { guard, commands } = setup();
    const secret = join(paths.dir, 'private-holiday.mp4');
    writeFileSync(secret, 'x');
    const project = makeProject({ assets: [makeAsset({ originalPath: secret })] });
    expect(guard.resolveAllowed(secret, 'read')).toBeNull();
    // Act
    await commands.autosave({ project, originalPath: null });
    const recovered = await commands.recover({ projectId: project.id });
    // Assert: the asset is reported missing and no read grant exists
    expect(recovered.ok && recovered.data.missingAssetIds).toEqual([project.assets[0]?.id]);
    expect(guard.resolveAllowed(secret, 'read')).toBeNull();
  });

  it('test_projectCommands_recover_does_not_trust_a_hand_written_grantedMedia_for_other_files_H1', async () => {
    // Arrange: a record written without main's stamp (old format or forged) grants nothing
    const { guard, commands } = setup();
    const secret = join(paths.dir, 'private.mp4');
    writeFileSync(secret, 'x');
    const project = makeProject({ assets: [makeAsset({ originalPath: secret })] });
    await writeAutosave(paths.autosaveDir, project, null); // no grantedMedia argument
    // Act
    await commands.recover({ projectId: project.id });
    // Assert
    expect(guard.resolveAllowed(secret, 'read')).toBeNull();
  });

  it('test_autosave_record_stamps_only_media_main_had_granted_H1', async () => {
    const { guard, commands } = setup();
    const picked = join(paths.dir, 'picked.mp4');
    const named = join(paths.dir, 'named.mp4');
    writeFileSync(picked, 'x');
    writeFileSync(named, 'x');
    guard.allowRead(picked);
    const project = makeProject({ assets: [makeAsset({ originalPath: picked }), makeAsset({ originalPath: named })] });
    await commands.autosave({ project, originalPath: null });
    const raw = JSON.parse((await import('node:fs')).readFileSync(join(paths.autosaveDir, `${project.id}.json`), 'utf8')) as { grantedMedia: string[] };
    expect(raw.grantedMedia).toEqual([picked]);
  });
});

describe('M2 autosave and save are serialised per project', () => {
  it('test_projectCommands_autosave_in_flight_then_manual_save_leaves_no_autosave_M2', async () => {
    // Arrange: the autosave write is slow (gate), the manual save is issued while it is in flight
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const guard = createPathGuard();
    const target = join(paths.dir, 'p.beto.json');
    guard.allowWrite(target);
    const commands = createProjectCommands({
      guard,
      autosaveDir: paths.autosaveDir,
      recent: memoryRecent(),
      autosaveWriter: async (...args) => (await gate, writeAutosave(...args)),
    });
    const project = makeProject();
    // Act
    const autosave = commands.autosave({ project, originalPath: target });
    const save = commands.save({ path: target, project });
    await new Promise((r) => setTimeout(r, 20));
    release();
    await Promise.all([autosave, save]);
    // Assert: the stale autosave did not land after the save removed it
    expect(readdirSync(paths.autosaveDir)).toEqual([]);
  });

  it('test_projectCommands_recover_does_not_grant_write_when_the_original_was_saved_after_the_autosave_M2', async () => {
    // Arrange: a stale autosave of a project whose file was saved later (e.g. the discard after save had failed)
    const original = join(paths.dir, 'p.beto.json');
    const { guard, commands } = setup([original]);
    const project = makeProject();
    guard.allowWrite(original);
    writeFileSync(original, JSON.stringify(project));
    await commands.autosave({ project, originalPath: original });
    const future = new Date(Date.now() + 60_000);
    utimesSync(original, future, future); // the saved file is newer than the autosave
    guard.clearGrants();
    // Act
    const recovered = await commands.recover({ projectId: project.id });
    // Assert: the project is offered, but Ctrl+S cannot silently overwrite the newer file
    expect(recovered.ok).toBe(true);
    expect(guard.resolveAllowed(original, 'write')).toBeNull();
  });
});

describe('L1 recent entry must be a project file before it is granted', () => {
  it('test_projectCommands_open_recent_entry_with_a_non_project_extension_gets_no_read_grant_L1', async () => {
    // Arrange: a tampered recent-projects.json names a regular non-project file
    const notes = join(paths.dir, 'notes.txt');
    writeFileSync(notes, 'private');
    const { guard, commands } = setup([notes]);
    // Act
    const opened = await commands.open({ path: notes });
    // Assert
    expect(opened).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(guard.resolveAllowed(notes, 'read')).toBeNull();
  });
});

describe('L5 failures are logged without paths', () => {
  it('test_projectCommands_failed_save_logs_channel_and_errno_without_the_path_L5', async () => {
    // Arrange
    const { guard, commands } = setup();
    const file = join(paths.dir, 'no-such-dir', 'secret-name.beto.json');
    guard.allowWrite(file);
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    // Act
    const saved = await commands.save({ path: file, project: makeProject() });
    // Assert
    expect(saved.ok).toBe(false);
    expect(warn).toHaveBeenCalledWith('project io failed', { channel: 'project:save', code: 'IO_PERMISSION_DENIED', reason: 'ENOENT' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-name');
    warn.mockRestore();
  });

  it('test_projectCommands_failed_open_logs_channel_and_code_L5', async () => {
    const { guard, commands } = setup();
    const bad = writeProject('bad.beto.json');
    writeFileSync(bad, '{ nope');
    guard.allowRead(bad);
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    await commands.open({ path: bad });
    expect(warn).toHaveBeenCalledWith('project io failed', { channel: 'project:open', code: 'PROJECT_PARSE_ERROR' });
    warn.mockRestore();
  });
});

describe('M5 autosave records are capped', () => {
  it('test_autosave_listRecovery_prunes_records_beyond_the_count_cap_at_startup_M5', async () => {
    // Arrange: 55 records written past the write-time cap (as an older app version could have left them); a foreign file
    // must survive. The age rule has its own test (R4): here only the count decides.
    mkdirSync(paths.autosaveDir, { recursive: true });
    const now = Date.now();
    const ids: string[] = [];
    for (let i = 0; i < 55; i++) {
      const p = makeProject();
      ids.push(p.id);
      await writeAutosave(paths.autosaveDir, p, null, [], { maxRecords: 1000 });
      const t = new Date(now - i * 1000); // i = 0 newest
      utimesSync(join(paths.autosaveDir, `${p.id}.json`), t, t);
    }
    writeFileSync(join(paths.autosaveDir, 'notes.txt'), 'keep');
    // Act
    const listed = await listRecovery(paths.autosaveDir, { now });
    // Assert: newest 50 kept, the 5 oldest deleted, foreign file untouched
    expect(listed).toHaveLength(50);
    expect(listed.map((i) => i.projectId)).toEqual(expect.arrayContaining(ids.slice(0, 50)));
    expect(existsSync(join(paths.autosaveDir, `${ids[54]}.json`))).toBe(false);
    expect(readdirSync(paths.autosaveDir).filter((n) => n.endsWith('.json'))).toHaveLength(50);
    expect(existsSync(join(paths.autosaveDir, 'notes.txt'))).toBe(true);
  });
});
