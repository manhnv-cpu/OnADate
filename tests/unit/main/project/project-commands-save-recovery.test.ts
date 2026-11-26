// project:save / autosave / recovery through the command layer.
import { readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeAutosave } from '../../../../src/main/project/autosave-service';
import { makeAsset, makeProject } from '../../../support/project-builder';
import { paths, setup, useTempDirs } from './command-fixtures';

useTempDirs();

describe('projectCommands save', () => {
  it('test_projectCommands_save_without_a_write_grant_is_denied_and_writes_nothing', async () => {
    // Arrange: only a READ grant (e.g. an imported media file path, or a project opened read-only)
    const { guard, commands } = setup();
    const file = join(paths.dir, 'p.beto.json');
    guard.allowRead(file);
    // Act + Assert
    expect(await commands.save({ path: file, project: makeProject() })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(readdirSync(paths.dir)).not.toContain('p.beto.json');
  });

  it('test_projectCommands_save_to_a_write_granted_non_project_extension_is_refused', async () => {
    const { guard, commands } = setup();
    const file = join(paths.dir, 'notes.txt');
    writeFileSync(file, 'precious');
    guard.allowWrite(file);
    expect(await commands.save({ path: file, project: makeProject() })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(readFileSync(file, 'utf8')).toBe('precious');
  });

  it('test_projectCommands_save_through_a_symlink_writes_the_canonical_file_not_the_link_name', async () => {
    // Arrange: grant is on the canonical target; the renderer passes the link name
    const { guard, commands } = setup();
    const real = join(paths.dir, 'real.beto.json');
    writeFileSync(real, JSON.stringify(makeProject()));
    symlinkSync(real, join(paths.dir, 'link.beto.json'));
    guard.allowWrite(real);
    // Act
    const saved = await commands.save({ path: join(paths.dir, 'link.beto.json'), project: makeProject({ name: 'via link' }) });
    // Assert
    expect(saved.ok).toBe(true);
    expect(JSON.parse(readFileSync(real, 'utf8'))).toMatchObject({ name: 'via link' });
    expect(readdirSync(paths.dir).sort()).toEqual(['app', 'link.beto.json', 'real.beto.json']);
  });

  it('test_projectCommands_save_refuses_a_target_that_is_a_symlink_to_a_non_project_file_N01', async () => {
    // Arrange: `x.beto.json -> notes.txt`; a write grant on the link's canonical target would be notes.txt
    const { guard, commands } = setup();
    const notes = join(paths.dir, 'notes.txt');
    writeFileSync(notes, 'precious');
    symlinkSync(notes, join(paths.dir, 'x.beto.json'));
    guard.allowWrite(join(paths.dir, 'x.beto.json')); // canonicalises to notes.txt
    // Act
    const saved = await commands.save({ path: join(paths.dir, 'x.beto.json'), project: makeProject() });
    // Assert
    expect(saved).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(readFileSync(notes, 'utf8')).toBe('precious');
  });

  it('test_projectCommands_save_success_adds_recent_and_removes_the_projects_autosave', async () => {
    const { guard, recent, commands } = setup();
    const file = join(paths.dir, 'p.beto.json');
    guard.allowWrite(file);
    const project = makeProject({ name: 'Lưu' });
    await writeAutosave(paths.autosaveDir, project, file);
    const saved = await commands.save({ path: file, project });
    expect(saved.ok).toBe(true);
    expect(recent.added).toEqual([{ path: file, name: 'Lưu' }]);
    expect(readdirSync(paths.autosaveDir)).toEqual([]);
  });

  it('test_projectCommands_save_failure_keeps_the_autosave', async () => {
    const { guard, commands } = setup();
    const file = join(paths.dir, 'missing-paths.dir', 'p.beto.json');
    guard.allowWrite(file);
    const project = makeProject();
    await writeAutosave(paths.autosaveDir, project, null);
    expect(await commands.save({ path: file, project })).toMatchObject({ ok: false });
    expect(readdirSync(paths.autosaveDir)).toEqual([`${project.id}.json`]);
  });
});

describe('projectCommands autosave and recovery', () => {
  it('test_projectCommands_autosave_stores_originalPath_only_when_it_is_write_granted', async () => {
    const { guard, commands } = setup();
    const granted = join(paths.dir, 'granted.beto.json');
    guard.allowWrite(granted);
    const a = makeProject();
    const b = makeProject();
    await commands.autosave({ project: a, originalPath: granted });
    await commands.autosave({ project: b, originalPath: '/etc/passwd' });
    const listed = await commands.listRecovery();
    expect(listed.ok && Object.fromEntries(listed.data.items.map((i) => [i.projectId, i.originalPath]))).toEqual({ [a.id]: granted, [b.id]: null });
  });

  it('test_projectCommands_recover_clears_old_grants_and_grants_the_media_main_had_granted_at_autosave_time', async () => {
    // Arrange: the media was granted (dialog pick) when the autosave was written, so main stamped it into the record
    const { guard, commands } = setup();
    const media = join(paths.dir, 'm.mp4');
    writeFileSync(media, 'x');
    const stale = join(paths.dir, 'stale.mp4');
    writeFileSync(stale, 'x');
    guard.allowRead(media);
    const project = makeProject({ assets: [makeAsset({ originalPath: media })] });
    await commands.autosave({ project, originalPath: null });
    guard.clearGrants(); // the session ended
    guard.allowRead(stale);
    // Act
    const recovered = await commands.recover({ projectId: project.id });
    // Assert
    expect(recovered.ok && recovered.data).toEqual({ project, missingAssetIds: [] });
    expect(guard.resolveAllowed(media, 'read')).toBe(media);
    expect(guard.resolveAllowed(stale, 'read')).toBeNull();
  });

  it('test_projectCommands_recover_grants_write_on_originalPath_only_when_it_is_in_the_recent_list', async () => {
    // Arrange: two autosaves; only one original path was saved/opened through main before
    const known = join(paths.dir, 'known.beto.json');
    const unknown = join(paths.dir, 'unknown.beto.json');
    const { guard, commands } = setup([known]);
    const a = makeProject();
    const b = makeProject();
    guard.allowWrite(known);
    guard.allowWrite(unknown);
    await writeAutosave(paths.autosaveDir, a, known);
    await writeAutosave(paths.autosaveDir, b, unknown);
    guard.clearGrants();
    // Act
    await commands.recover({ projectId: a.id });
    await commands.recover({ projectId: b.id });
    // Assert: recovering b cleared a's grant (one project at a time) and granted nothing for `unknown`
    expect(guard.resolveAllowed(unknown, 'write')).toBeNull();
    await commands.recover({ projectId: a.id });
    expect(guard.resolveAllowed(known, 'write')).toBe(known);
  });

  it('test_projectCommands_discardRecovery_removes_the_record', async () => {
    const { commands } = setup();
    const project = makeProject();
    await writeAutosave(paths.autosaveDir, project, null);
    const discarded = await commands.discardRecovery({ projectId: project.id });
    expect(discarded.ok && Object.keys(discarded.data)).toEqual([]);
    const listed = await commands.listRecovery();
    expect(listed.ok && listed.data.items).toEqual([]);
  });
});
