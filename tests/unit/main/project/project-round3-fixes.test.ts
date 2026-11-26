// Fix round 3 (re-audit 1 + re-review 2): N-01/L8 concurrent autosave cap, L1 write-grant clause.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_AUTOSAVE_RECORDS, writeAutosave } from '../../../../src/main/project/autosave-service';
import { makeProject } from '../../../support/project-builder';
import { paths, setup, useTempDirs, writeProject } from './command-fixtures';

useTempDirs();
const jsonCount = (): number => readdirSync(paths.autosaveDir).filter((n) => n.endsWith('.json')).length;

describe('N-01 / L8 the autosave record cap holds under concurrent new-id writes', () => {
  it('test_autosave_concurrent_new_ids_never_exceed_the_record_cap_N01', async () => {
    // Arrange: 50 records already on disk
    for (let i = 0; i < MAX_AUTOSAVE_RECORDS; i++) await writeAutosave(paths.autosaveDir, makeProject(), null);
    // Act: 20 fresh ids in one tick (a compromised renderer or a burst of windows)
    const results = await Promise.all(Array.from({ length: 20 }, () => writeAutosave(paths.autosaveDir, makeProject(), null)));
    // Assert
    expect(results.every((r) => r.ok)).toBe(true);
    expect(jsonCount()).toBeLessThanOrEqual(MAX_AUTOSAVE_RECORDS);
  });

  it('test_autosave_200_parallel_new_ids_from_empty_never_exceed_the_record_cap_L8', async () => {
    const results = await Promise.all(Array.from({ length: 200 }, () => writeAutosave(paths.autosaveDir, makeProject(), null)));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(jsonCount()).toBeLessThanOrEqual(MAX_AUTOSAVE_RECORDS);
  });

  it('test_autosave_parallel_rewrites_of_one_id_keep_a_single_record_and_evict_nothing_else', async () => {
    const keep = makeProject();
    for (let i = 0; i < 10; i++) await writeAutosave(paths.autosaveDir, makeProject(), null);
    await Promise.all(Array.from({ length: 30 }, () => writeAutosave(paths.autosaveDir, keep, null)));
    expect(jsonCount()).toBe(11);
    expect(readdirSync(paths.autosaveDir)).toContain(`${keep.id}.json`);
  });
});

describe('L1 a write-granted project file opens without a read grant or a recent entry', () => {
  it('test_projectCommands_open_write_granted_project_not_read_granted_not_in_recent_opens_L1', async () => {
    // Arrange: the user picked this existing file in a save panel (write grant only); main never remembered it
    const { guard, recent, commands } = setup();
    const file = writeProject('saved-as.beto.json', makeProject({ name: 'save as target' }));
    guard.allowWrite(file);
    expect(guard.isReadInput(file)).toBe(false);
    // Act
    const opened = await commands.open({ path: file });
    // Assert: allowed through the write grant, then remembered like any opened project
    expect(opened.ok).toBe(true);
    expect(guard.resolveAllowed(file, 'write')).toBe(join(paths.dir, 'saved-as.beto.json'));
    expect(recent.added.map((a) => a.path)).toEqual([file]);
  });
});
