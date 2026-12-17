// beto-cli `import` (FR-001 AC 1) against real ffprobe and the generated fixtures: the asset the CLI adds is the asset the app's
// media:import makes (same probe, same fingerprint, same relative path), only the id differs. `runCliImport` takes the path-guard grants as
// parameters so no Electron is needed. Needs `npm run ffmpeg:build` + `npm run fixtures:gen`.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { validateProjectDocument } from '../../../src/main/cli/cli-validate';
import { runCliImport } from '../../../src/main/cli/cli-import';
import type { CliCommand } from '../../../src/main/cli/cli-args';
import { importMedia } from '../../../src/main/media/media-import-service';
import { allowRead, allowWrite } from '../../../src/main/security/path-guard';
import { fixture, setupMediaHarness } from '../media/media-harness';
import type { MediaHarness } from '../media/media-harness';

type ImportCommand = Extract<CliCommand, { name: 'import' }>;
const deps = { allowRead, allowWrite };
const GOOD = 'coded-1080p30-h264-10s.mp4';

let h: MediaHarness;
let seq = 0;
beforeAll(() => void (h = setupMediaHarness()));
afterAll(() => h.cleanup());

/** A fresh project path in its own folder (the CLI never creates folders). */
function projectPath(): string {
  const dir = join(h.dir, `proj-${(seq += 1)}`);
  mkdirSync(dir);
  return join(dir, 'clip.beto.json');
}
const command = (o: Partial<ImportCommand> & Pick<ImportCommand, 'files' | 'project'>): ImportCommand => ({ name: 'import', ...o });
const readProject = (path: string): ProjectV1 => JSON.parse(readFileSync(path, 'utf8')) as ProjectV1;

describe('cliImport', () => {
  it('test_cliImport_fixture_asset_equals_app_import_except_id', async () => {
    // Arrange: the same granted fixture, the same project path
    const project = projectPath();
    const file = fixture(GOOD);
    // Act
    const app = await importMedia({ paths: [file], projectPath: project, projectFps: 30 });
    await h.idle();
    const cli = await runCliImport(command({ files: [file], project, aspect: '9:16' }), deps);
    // Assert: exit 0, one added id, and the saved asset equals the app's asset apart from the id
    if (!app.ok) throw new Error(app.error.code);
    const appAsset = app.data.assets[0] as MediaAsset;
    const saved = readProject(project).assets;
    expect(cli.exit).toBe(0);
    expect(cli.out).toEqual({ added: [saved[0]?.id], failed: [] });
    expect(saved).toHaveLength(1);
    expect({ ...saved[0], id: '' }).toEqual({ ...appAsset, id: '' });
    expect(saved[0]?.relativePath).not.toBeNull(); // the project sits beside the fixtures' tree, so the path is stored relative like the app does
  });

  it('test_cliImport_new_project_with_aspect_creates_valid_project', async () => {
    // Arrange
    const project = projectPath();
    // Act
    const r = await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '9:16' }), deps);
    // Assert: the written file passes the CLI validator, has the aspect and the project name is the file stem
    const written = JSON.parse(readFileSync(project, 'utf8')) as unknown;
    expect(r.exit).toBe(0);
    expect(validateProjectDocument(written)).toMatchObject({ ok: true, errors: [] });
    expect(written).toMatchObject({ name: 'clip', settings: { aspect: '9:16' }, assets: [{ kind: 'video' }] });
  });

  it('test_cliImport_existing_project_appends_assets_and_keeps_the_rest', async () => {
    // Arrange
    const project = projectPath();
    await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '16:9' }), deps);
    const before = readProject(project);
    // Act
    const r = await runCliImport(command({ files: [fixture('sine-1khz-10s.wav')], project }), deps);
    // Assert
    const after = readProject(project);
    expect(r.exit).toBe(0);
    expect(after.assets.map((a) => a.kind)).toEqual(['video', 'audio']);
    expect(after.assets[0]).toEqual(before.assets[0]);
    expect({ ...after, assets: [], updatedAt: '' }).toEqual({ ...before, assets: [], updatedAt: '' });
  });

  it('test_cliImport_unsupported_extension_fails_and_leaves_project_bytes_unchanged', async () => {
    // Arrange: a valid project, then a text file named like a note
    const project = projectPath();
    await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '16:9' }), deps);
    const bytes = readFileSync(project);
    const note = h.place('note.txt', Buffer.from('not media'));
    // Act
    const r = await runCliImport(command({ files: [note], project }), deps);
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ added: [], failed: [{ path: note, code: 'MEDIA_UNSUPPORTED', reason: 'extension' }] });
    expect(readFileSync(project).equals(bytes)).toBe(true);
  });

  it('test_cliImport_one_bad_file_does_not_stop_the_others_but_exit_is_1', async () => {
    // Arrange: AC-009 behaviour, through the CLI
    const project = projectPath();
    const files = [fixture('corrupt-truncated.mp4'), fixture(GOOD), join(h.dir, 'media', 'ghost.mp4')];
    // Act
    const r = await runCliImport(command({ files, project, aspect: '9:16' }), deps);
    // Assert
    const out = r.out as { added: string[]; failed: { path: string; code: string }[] };
    expect(r.exit).toBe(1);
    expect(out.added).toHaveLength(1);
    expect(out.failed.map((f) => f.code)).toEqual(['MEDIA_PROBE_FAILED', 'MEDIA_NOT_FOUND']);
    expect(readProject(project).assets).toHaveLength(1);
  });

  it('test_cliImport_existing_project_with_aspect_is_usage_error', async () => {
    // Arrange
    const project = projectPath();
    await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '9:16' }), deps);
    const bytes = readFileSync(project);
    // Act
    const r = await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '16:9' }), deps);
    // Assert
    expect(r.exit).toBe(2);
    expect(r.err?.code).toBe('USAGE');
    expect(readFileSync(project).equals(bytes)).toBe(true);
  });

  it('test_cliImport_missing_project_without_aspect_is_usage_error_and_creates_nothing', async () => {
    // Arrange
    const project = projectPath();
    // Act
    const r = await runCliImport(command({ files: [fixture(GOOD)], project }), deps);
    // Assert
    expect(r.exit).toBe(2);
    expect(r.err?.code).toBe('USAGE');
    expect(() => readFileSync(project)).toThrow(/ENOENT/);
  });

  it('test_cliImport_unknown_aspect_and_non_beto_project_name_are_usage_errors', async () => {
    // Arrange
    const project = projectPath();
    // Act
    const badAspect = await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '2:1' }), deps);
    const badName = await runCliImport(command({ files: [fixture(GOOD)], project: join(h.dir, 'plain.json'), aspect: '9:16' }), deps);
    // Assert
    expect([badAspect.exit, badName.exit]).toEqual([2, 2]);
    expect(badAspect.err?.code).toBe('USAGE');
    expect(badName.err?.code).toBe('USAGE');
  });

  it('test_cliImport_new_project_takes_fps_from_the_option_and_defaults_to_30', async () => {
    // Arrange
    const sixty = projectPath();
    const dflt = projectPath();
    // Act
    await runCliImport(command({ files: [fixture(GOOD)], project: sixty, aspect: '16:9', fps: 60 }), deps);
    await runCliImport(command({ files: [fixture(GOOD)], project: dflt, aspect: '16:9' }), deps);
    // Assert
    expect([readProject(sixty).settings.fps, readProject(dflt).settings.fps]).toEqual([60, 30]);
  });

  it('test_cliImport_existing_project_with_explicit_fps_is_usage_error_and_bytes_unchanged', async () => {
    // Arrange: a 30 fps project, then --fps 60 would be dropped silently if it were accepted
    const project = projectPath();
    await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '16:9' }), deps);
    const bytes = readFileSync(project);
    // Act
    const r = await runCliImport(command({ files: [fixture(GOOD)], project, fps: 60 }), deps);
    // Assert
    expect(r.exit).toBe(2);
    expect(r.err?.code).toBe('USAGE');
    expect(readFileSync(project).equals(bytes)).toBe(true);
  });

  it('test_cliImport_unresolvable_project_path_with_aspect_is_usage_error_not_internal', async () => {
    // Arrange: a NUL byte cannot be canonicalised (path guard fails closed), so the project path cannot be granted
    const project = join(h.dir, 'bad\u0000name.beto.json');
    // Act
    const withAspect = await runCliImport(command({ files: [fixture(GOOD)], project, aspect: '9:16' }), deps);
    const without = await runCliImport(command({ files: [fixture(GOOD)], project }), deps);
    // Assert
    expect([withAspect.exit, without.exit]).toEqual([2, 2]);
    expect([withAspect.err?.code, without.err?.code]).toEqual(['USAGE', 'USAGE']);
  });

  it('test_cliImport_v1_project_is_migrated_saved_in_place_with_a_v1_bak_and_the_report_names_it', async () => {
    // Arrange: a REAL v1 file (BETO 0.1.1 output) copied next to nothing else; the committed fixture itself is never written
    const project = projectPath();
    const fixtureFile = resolve(__dirname, '../../fixtures/projects/v1-16x9-basic.beto.json');
    copyFileSync(fixtureFile, project);
    const original = readFileSync(project);
    const parsed = JSON.parse(original.toString('utf8')) as { schemaVersion: number; assets: unknown[] };
    const from = parsed.schemaVersion;
    const before = parsed.assets.length;
    const bak = join(project, '..', `clip.v${from}.bak.json`);
    // Act
    const r = await runCliImport(command({ files: [fixture(GOOD)], project }), deps);
    const afterFirst = readProject(project);
    // Assert: migrated + saved in place, the original bytes are in the backup, and the JSON output tells the agent both
    expect(r.exit).toBe(0);
    expect(r.out).toEqual({ added: [expect.any(String) as string], failed: [], migratedFrom: from, backup: bak });
    expect(existsSync(bak)).toBe(true);
    expect(readFileSync(bak).equals(original)).toBe(true);
    expect(validateProjectDocument(afterFirst)).toMatchObject({ ok: true, errors: [] });
    expect(afterFirst.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(afterFirst.assets).toHaveLength(before + 1); // the fixture's own assets are kept, the import is appended
  });

  it('test_cliImport_second_different_v1_file_at_the_same_path_reports_backupKept_earlier_and_no_backup', async () => {
    // Arrange: first v1 document imported (its original goes to the backup), then a DIFFERENT v1 document is put at the same path (a restored copy)
    const project = projectPath();
    const first = readFileSync(resolve(__dirname, '../../fixtures/projects/v1-16x9-basic.beto.json'));
    writeFileSync(project, first);
    const bak = join(project, '..', 'clip.v1.bak.json');
    await runCliImport(command({ files: [fixture(GOOD)], project }), deps);
    const second = Buffer.from(JSON.stringify({ ...(JSON.parse(first.toString('utf8')) as object), name: 'Another v1 document' }, null, 2));
    writeFileSync(project, second);
    // Act
    const r = await runCliImport(command({ files: [fixture('sine-1khz-10s.wav')], project }), deps);
    // Assert: saveProjectFile keeps the FIRST backup, so the report must not name it as the second file's protection
    expect(r.exit).toBe(0);
    expect(r.out).toEqual({ added: [expect.any(String) as string], failed: [], migratedFrom: 1, backupKept: 'earlier' });
    expect(readFileSync(bak).equals(first)).toBe(true);
    expect(readFileSync(bak).equals(second)).toBe(false);
    expect(readProject(project).name).toBe('Another v1 document'); // the second file was migrated and saved in place: its original bytes are gone
  });

  it('test_cliImport_current_file_after_a_v1_import_reports_no_migration_fields', async () => {
    // Arrange
    const project = projectPath();
    copyFileSync(resolve(__dirname, '../../fixtures/projects/v1-16x9-basic.beto.json'), project);
    await runCliImport(command({ files: [fixture(GOOD)], project }), deps);
    // Act: the live file is current now, no backup is attempted
    const r = await runCliImport(command({ files: [fixture('sine-1khz-10s.wav')], project }), deps);
    // Assert
    expect(r.out).toEqual({ added: [expect.any(String) as string], failed: [] });
  });

  it('test_cliImport_v1_project_when_every_file_fails_stays_byte_for_byte_and_writes_no_backup', async () => {
    // Arrange
    const project = projectPath();
    copyFileSync(resolve(__dirname, '../../fixtures/projects/v1-16x9-basic.beto.json'), project);
    const original = readFileSync(project);
    // Act
    const r = await runCliImport(command({ files: [join(h.dir, 'media', 'ghost.mp4')], project }), deps);
    // Assert
    expect(r.exit).toBe(1);
    expect(readFileSync(project).equals(original)).toBe(true);
    expect(existsSync(join(project, '..', 'clip.v1.bak.json'))).toBe(false);
  });
});
