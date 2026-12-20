// database/MIGRATION_PLAN.md "Test bắt buộc mỗi bước", step 2 -> 3 (T-111): a REAL v2 project file (tests/fixtures/projects/v2-4x3-basic.beto.json,
// written at base commit 85d2540 from the v1 fixture with a 4:3 project and the `1080p-4x3` preset, and checked by that commit's validator; never
// regenerated from today's code) goes through the DEFAULT migration registry: open -> migrate -> validate -> snapshot -> first save leaves
// `<stem>.v2.bak.json` -> current version on disk. The v1 fixture keeps its own test (project-v1-fixture-migration.test.ts).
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

const FIXTURE = resolve(__dirname, '../../../fixtures/projects/v2-4x3-basic.beto.json');
const fixtureBytes = (): Buffer => readFileSync(FIXTURE);
const fixtureDoc = (): Record<string, unknown> => JSON.parse(fixtureBytes().toString('utf8')) as Record<string, unknown>;
const noGrant = (c: string): string => c;

let dir: string;
let file: string;
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-v2fix-')));
  file = join(dir, 'vlog43.beto.json');
  copyFileSync(FIXTURE, file);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('v2 project fixture through the default migration registry', () => {
  it('test_projectMigration_v2_fixture_is_a_genuine_v2_document', () => {
    // Arrange + Act
    const doc = fixtureDoc();
    // Assert: version 2 with v2-only content (4:3 + its preset), content in every list, refused by the current validator until migrated
    expect(doc.schemaVersion).toBe(2);
    expect(MIGRATIONS[2]).toBeTypeOf('function');
    expect(doc.settings).toMatchObject({ aspect: '4:3', width: 1440, height: 1080 });
    expect(doc.lastExport).toMatchObject({ presetId: '1080p-4x3' });
    for (const list of ['assets', 'tracks', 'clips', 'textOverlays', 'subtitleCues', 'transitions']) expect((doc[list] as unknown[]).length, list).toBeGreaterThan(0);
    expect(validateProjectV1(doc).ok).toBe(false);
  });

  it('test_projectMigration_v2_fixture_open_migrates_to_current_and_matches_snapshot', async () => {
    // Arrange: the snapshot is the fixture with only schemaVersion moved
    const expected: Record<string, unknown> = { ...fixtureDoc(), schemaVersion: CURRENT_SCHEMA_VERSION };
    // Act
    const opened = await openProjectFile(file, { grant: noGrant });
    // Assert
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.data.migratedFrom).toBe(2);
    expect(validateProjectV1(opened.data.project).ok).toBe(true);
    expect({ ...opened.data.project, assets: expected.assets }).toEqual(expected); // asset paths are re-resolved by open; everything else is untouched
    expect(readFileSync(file).equals(fixtureBytes())).toBe(true); // opening writes nothing
    expect(readdirSync(dir)).toEqual(['vlog43.beto.json']);
  });

  it('test_projectMigration_v2_fixture_first_save_writes_v2_bak_with_original_bytes', async () => {
    // Arrange
    const opened = await openProjectFile(file, { grant: noGrant });
    if (!opened.ok) throw new Error('fixture did not open');
    // Act
    const first = await saveProjectFile(file, { ...opened.data.project, name: 'Đã sửa' });
    const second = await saveProjectFile(file, { ...opened.data.project, name: 'Đã sửa lần 2' });
    // Assert: the backup holds the original v2 bytes, taken once; the live file reopens without migrating
    expect(first.ok && second.ok).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(['vlog43.beto.json', 'vlog43.v2.bak.json']);
    expect(readFileSync(join(dir, 'vlog43.v2.bak.json')).equals(fixtureBytes())).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ schemaVersion: CURRENT_SCHEMA_VERSION, name: 'Đã sửa lần 2' });
    const reopened = await openProjectFile(file, { grant: noGrant });
    expect(reopened.ok && reopened.data.migratedFrom).toBeUndefined();
  });

  it('test_projectMigration_v2_fixture_in_an_autosave_record_recovers_as_the_current_version', async () => {
    // Arrange: an autosave record whose project is the v2 fixture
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
    expect(recovered.ok && recovered.data.migratedFrom).toBe(2);
    expect(recovered.ok && recovered.data.project.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(recovered.ok && validateProjectV1(recovered.data.project).ok).toBe(true);
  });
});
