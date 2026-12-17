// beto-cli `import` backup report on the paths a real save makes hard to reach (review R2 lows): the backup is written but the atomic write
// fails, and the save succeeds but no backup file exists. saveProjectFile and the probe are replaced; everything else (read, migrate, vet, report) is real.
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import { makeAsset } from '../../../support/project-builder';

const save = vi.hoisted(() => vi.fn());
vi.mock('../../../../src/main/project/project-file-service', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../../src/main/project/project-file-service')>()), saveProjectFile: save }));
vi.mock('../../../../src/main/media/media-import-service', () => ({ importMediaFile: async () => ok(makeAsset()) }));

import { runCliImport } from '../../../../src/main/cli/cli-import';

const FIXTURE = resolve(__dirname, '../../../fixtures/projects/v1-16x9-basic.beto.json');
const deps = { allowRead: (p: string) => p, allowWrite: (p: string) => p };
let dir = '';
let project = '';
let media = '';
let bak = '';
beforeAll(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-backup-report-')))));
afterAll(() => rmSync(dir, { recursive: true, force: true })); // the folder made above
beforeEach(() => {
  project = join(dir, 'clip.beto.json');
  bak = join(dir, 'clip.v1.bak.json');
  media = join(dir, 'a.mp4');
  copyFileSync(FIXTURE, project);
  writeFileSync(media, 'x');
  rmSync(bak, { force: true });
  save.mockReset();
});

describe('cliImport backup report', () => {
  it('test_cliImport_backup_written_but_atomic_write_fails_reports_the_error_with_migratedFrom_and_backup', async () => {
    // Arrange: like saveProjectFile when the backup landed and the rename then failed
    save.mockImplementation(async (path: string) => {
      writeFileSync(bak, readFileSync(path));
      return fail('IO_PERMISSION_DENIED', 'The file cannot be accessed');
    });
    // Act
    const r = await runCliImport({ name: 'import', files: [media], project }, deps);
    // Assert: the backup file exists and holds the original, so the report says so even though the save failed
    expect(r.exit).toBe(1);
    expect(r.err).toEqual({ code: 'IO_PERMISSION_DENIED', message: 'The file cannot be accessed' });
    expect(r.out).toMatchObject({ added: [expect.any(String) as string], migratedFrom: 1, backup: bak });
  });

  it('test_cliImport_save_ok_but_no_backup_file_reports_migratedFrom_without_backup_and_without_backupKept', async () => {
    // Arrange: a save that did not leave a backup (the case the existsSync check guards)
    save.mockResolvedValue(ok({ savedAt: '2026-12-17T00:00:00.000Z' }));
    // Act
    const r = await runCliImport({ name: 'import', files: [media], project }, deps);
    // Assert
    expect(r.exit).toBe(0);
    expect(r.out).toEqual({ added: [expect.any(String) as string], failed: [], migratedFrom: 1 });
  });

  it('test_cliImport_save_fails_before_any_backup_reports_migratedFrom_only', async () => {
    // Arrange
    save.mockResolvedValue(fail('PROJECT_SCHEMA_INVALID', 'The project does not match the project format'));
    // Act
    const r = await runCliImport({ name: 'import', files: [media], project }, deps);
    // Assert
    expect(r.out).toEqual({ added: [expect.any(String) as string], failed: [], migratedFrom: 1 });
  });
});
