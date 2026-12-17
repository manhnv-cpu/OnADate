// beto-cli `validate` command result: exit code + stdout JSON + stderr error line (FR-001 AC 2; exit codes: plan phase 01 F4).
// Each test writes its own files in a throwaway folder.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';
import { runCliValidate } from '../../../../src/main/cli/cli-validate';

let dir = '';
beforeAll(() => void (dir = mkdtempSync(join(tmpdir(), 'beto-cli-validate-'))));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const write = (name: string, body: unknown): string => {
  const path = join(dir, name);
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body));
  return path;
};
function project(starts: number[]) {
  const track = makeTrack('video');
  const asset = makeAsset();
  return makeProject({ schemaVersion: CURRENT_SCHEMA_VERSION, assets: [asset], tracks: [track], clips: starts.map((timelineStartUs) => makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs })) });
}

describe('cliValidateCommand', () => {
  it('test_cliValidateCommand_valid_file_exits_0_with_ok_true_and_no_errors', async () => {
    // Arrange
    const path = write('good.beto.json', project([0, 4_000_000]));
    // Act
    const r = await runCliValidate({ name: 'validate', project: path });
    // Assert
    expect(r).toEqual({ exit: 0, out: { ok: true, errors: [] } });
  });

  it('test_cliValidateCommand_overlap_exits_1_with_CLIP_OVERLAP_on_stdout', async () => {
    // Arrange
    const doc = project([0, 2_000_000]);
    const path = write('overlap.beto.json', doc);
    // Act
    const r = await runCliValidate({ name: 'validate', project: path });
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ ok: false, errors: [{ code: 'CLIP_OVERLAP', entityId: doc.clips[1]?.id, path: '/clips/1/timelineStartUs', message: expect.any(String) as string }] });
    expect(r.err).toBeUndefined();
  });

  it('test_cliValidateCommand_not_json_exits_1_with_PROJECT_PARSE_ERROR', async () => {
    // Act
    const r = await runCliValidate({ name: 'validate', project: write('bad.beto.json', '{oops') });
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toMatchObject({ ok: false, errors: [{ code: 'PROJECT_PARSE_ERROR' }] });
  });

  it('test_cliValidateCommand_missing_file_exits_2_with_a_code_and_no_stdout', async () => {
    // Act
    const r = await runCliValidate({ name: 'validate', project: join(dir, 'nope.beto.json') });
    // Assert
    expect(r).toEqual({ exit: 2, err: { code: 'PROJECT_FILE_NOT_FOUND', message: expect.any(String) as string } });
  });
});
