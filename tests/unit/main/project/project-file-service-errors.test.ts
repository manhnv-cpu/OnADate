// open/save error mapping of the project file service (split from project-file-service.test.ts).
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openProjectFile } from '../../../../src/main/project/project-file-service';
import { makeAsset, makeClip, makeProject } from '../../../support/project-builder';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-pfs-err-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const noGrant = (c: string): string => c;

describe('projectService open errors', () => {
  it('test_projectService_open_invalid_json_returns_PROJECT_PARSE_ERROR_without_echoing_content', async () => {
    const file = join(dir, 'bad.beto.json');
    writeFileSync(file, '{"name": "Riêng tư bí mật", ');
    const opened = await openProjectFile(file, { grant: noGrant });
    expect(opened).toMatchObject({ ok: false, error: { code: 'PROJECT_PARSE_ERROR', retryable: false } });
    expect(JSON.stringify(opened)).not.toContain('bí mật');
  });

  it('test_projectService_open_schema_violation_returns_PROJECT_SCHEMA_INVALID', async () => {
    const file = join(dir, 'bad.beto.json');
    writeFileSync(file, JSON.stringify({ ...makeProject(), settings: { aspect: '4:3' } }));
    expect(await openProjectFile(file, { grant: noGrant })).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_INVALID' } });
  });

  it('test_projectService_open_constraint_violation_returns_PROJECT_SCHEMA_INVALID', async () => {
    // Arrange: a clip on a track that does not exist (shape valid, meaning invalid)
    const asset = makeAsset();
    const clip = makeClip({ trackId: '00000000-0000-4000-8000-00000000dead', assetId: asset.id });
    const file = join(dir, 'bad.beto.json');
    writeFileSync(file, JSON.stringify(makeProject({ assets: [asset], clips: [clip] })));
    // Act + Assert
    expect(await openProjectFile(file, { grant: noGrant })).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_INVALID', details: { violations: [{ code: 'REF_MISSING' }] } } });
  });

  it('test_projectService_open_file_over_the_size_cap_returns_PROJECT_PARSE_ERROR', async () => {
    const file = join(dir, 'big.beto.json');
    writeFileSync(file, JSON.stringify(makeProject()));
    expect(await openProjectFile(file, { grant: noGrant, maxBytes: 10 })).toMatchObject({ ok: false, error: { code: 'PROJECT_PARSE_ERROR' } });
  });

  it('test_projectService_open_a_symlink_is_refused_O_NOFOLLOW', async () => {
    const real = join(dir, 'real.beto.json');
    writeFileSync(real, JSON.stringify(makeProject()));
    symlinkSync(real, join(dir, 'link.beto.json'));
    expect(await openProjectFile(join(dir, 'link.beto.json'), { grant: noGrant })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'ELOOP' } } });
  });

  it('test_projectService_open_missing_file_returns_IO_PERMISSION_DENIED_not_found', async () => {
    expect(await openProjectFile(join(dir, 'nope.beto.json'), { grant: noGrant })).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'ENOENT' } } });
  });
});
