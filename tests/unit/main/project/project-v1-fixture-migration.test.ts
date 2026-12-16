// database/MIGRATION_PLAN.md "Test bắt buộc mỗi bước": a REAL v1 project file (tests/fixtures/projects/v1-16x9-basic.beto.json, written by the
// base-commit 830307a builders and checked by that commit's validator, never regenerated from today's builders) goes through the DEFAULT migration
// registry: open -> migrate to the current version -> validate -> compare with a snapshot -> first save leaves `<stem>.v1.bak.json` -> v2 on disk.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readAutosave, writeAutosave } from '../../../../src/main/project/autosave-service';
import { openProjectFile, saveProjectFile } from '../../../../src/main/project/project-file-service';
import { MIGRATIONS } from '../../../../src/shared/project-migrations';
import { validateProjectV1 } from '../../../../src/shared/project/project-schema';
import { CURRENT_SCHEMA_VERSION } from '../../../../src/shared/project/project-types';
import { makeProject } from '../../../support/project-builder';

const FIXTURE = resolve(__dirname, '../../../fixtures/projects/v1-16x9-basic.beto.json');
const fixtureBytes = (): Buffer => readFileSync(FIXTURE);
const fixtureDoc = (): Record<string, unknown> => JSON.parse(fixtureBytes().toString('utf8')) as Record<string, unknown>;
const noGrant = (c: string): string => c;

let dir: string;
let file: string;
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-v1fix-')));
  file = join(dir, 'vlog.beto.json');
  copyFileSync(FIXTURE, file);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('v1 project fixture through the default migration registry', () => {
  it('test_projectMigration_v1_fixture_is_a_genuine_v1_document', () => {
    // Arrange + Act
    const doc = fixtureDoc();
    // Assert: version 1, content in every list, and the current validator refuses it until it is migrated
    expect(doc.schemaVersion).toBe(1);
    expect(MIGRATIONS[1]).toBeTypeOf('function');
    for (const list of ['assets', 'tracks', 'clips', 'textOverlays', 'subtitleCues', 'transitions']) expect((doc[list] as unknown[]).length, list).toBeGreaterThan(0);
    expect(doc.lastExport).toMatchObject({ presetId: '720p' });
    expect(validateProjectV1(doc).ok).toBe(false);
  });

  it('test_projectMigration_v1_fixture_open_migrates_to_current_and_matches_snapshot', async () => {
    // Arrange: the snapshot is the fixture with only schemaVersion moved
    const expected: Record<string, unknown> = { ...fixtureDoc(), schemaVersion: CURRENT_SCHEMA_VERSION };
    // Act
    const opened = await openProjectFile(file, { grant: noGrant });
    // Assert
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.data.migratedFrom).toBe(1);
    expect(validateProjectV1(opened.data.project).ok).toBe(true);
    expect({ ...opened.data.project, assets: expected.assets }).toEqual(expected); // asset paths are re-resolved by open; everything else is untouched
    expect(readFileSync(file).equals(fixtureBytes())).toBe(true); // opening writes nothing
    expect(readdirSync(dir)).toEqual(['vlog.beto.json']);
  });

  it('test_projectMigration_v1_fixture_first_save_writes_bak_with_original_bytes_and_a_v2_file', async () => {
    // Arrange
    const opened = await openProjectFile(file, { grant: noGrant });
    if (!opened.ok) throw new Error('fixture did not open');
    // Act
    const first = await saveProjectFile(file, { ...opened.data.project, name: 'Đã sửa' });
    const second = await saveProjectFile(file, { ...opened.data.project, name: 'Đã sửa lần 2' });
    // Assert: backup holds the original v1 bytes, taken once; the live file is current-version and reopens without migrating
    expect(first.ok && second.ok).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(['vlog.beto.json', 'vlog.v1.bak.json']);
    expect(readFileSync(join(dir, 'vlog.v1.bak.json')).equals(fixtureBytes())).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ schemaVersion: CURRENT_SCHEMA_VERSION, name: 'Đã sửa lần 2' });
    const reopened = await openProjectFile(file, { grant: noGrant });
    expect(reopened.ok && reopened.data.migratedFrom).toBeUndefined();
    expect(readdirSync(dir).sort()).toEqual(['vlog.beto.json', 'vlog.v1.bak.json']);
  });

  it('test_projectMigration_v1_fixture_in_an_autosave_record_recovers_as_the_current_version', async () => {
    // Arrange: an autosave record (written by 0.1.1) whose project is the v1 fixture
    const autosaveDir = join(dir, 'autosave');
    const doc = fixtureDoc();
    await writeAutosave(autosaveDir, makeProject({ id: String(doc.id) }), null);
    const recordPath = join(autosaveDir, `${String(doc.id)}.json`);
    expect(existsSync(recordPath)).toBe(true);
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { project: unknown };
    record.project = doc;
    writeFileSync(recordPath, JSON.stringify(record));
    // Act
    const recovered = await readAutosave(autosaveDir, String(doc.id), { grant: noGrant });
    // Assert
    expect(recovered.ok && recovered.data.migratedFrom).toBe(1);
    expect(recovered.ok && recovered.data.project.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(recovered.ok && validateProjectV1(recovered.data.project).ok).toBe(true);
  });
});
