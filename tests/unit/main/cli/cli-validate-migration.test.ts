// beto-cli `validate` on a project from an older schema (T-110 merge, review M2 item 3): the file validates OK after the in-memory migration and
// the result says it was migrated, so an agent knows a later `import` will write a `<stem>.v<N>.bak.json`. The fixture is a REAL v1 file
// written by BETO 0.1.1 builders (tests/fixtures/projects/v1-16x9-basic.beto.json); its version is read from the file, never written here.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import { makeProject } from '../../../support/project-builder';
import { runCliValidate, validateProjectDocument } from '../../../../src/main/cli/cli-validate';

const FIXTURE = resolve(__dirname, '../../../fixtures/projects/v1-16x9-basic.beto.json');
const fixtureDoc = (): { schemaVersion: number } => JSON.parse(readFileSync(FIXTURE, 'utf8')) as { schemaVersion: number };

describe('cliValidate migration', () => {
  it('test_cliValidate_v1_fixture_validates_ok_and_reports_migratedFrom_with_the_file_version', () => {
    // Arrange
    const doc = fixtureDoc();
    expect(doc.schemaVersion).toBeLessThan(CURRENT_SCHEMA_VERSION); // the fixture must stay older than the current schema
    // Act
    const r = validateProjectDocument(doc);
    // Assert
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.migratedFrom).toBe(doc.schemaVersion);
    expect(r.project?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('test_cliValidate_current_schema_document_has_no_migratedFrom', () => {
    // Arrange
    const doc: unknown = JSON.parse(JSON.stringify(makeProject({ schemaVersion: CURRENT_SCHEMA_VERSION })));
    // Act
    const r = validateProjectDocument(doc);
    // Assert: `undefined`, not 0: the key is absent from the JSON the command prints
    expect(r.ok).toBe(true);
    expect(r.migratedFrom).toBeUndefined();
  });

  it('test_cliValidateCommand_v1_file_exits_0_and_prints_migratedFrom', async () => {
    // Act: read-only command, so the committed fixture is used in place
    const r = await runCliValidate({ name: 'validate', project: FIXTURE });
    // Assert
    expect(r).toEqual({ exit: 0, out: { ok: true, errors: [], migratedFrom: fixtureDoc().schemaVersion } });
  });
});
