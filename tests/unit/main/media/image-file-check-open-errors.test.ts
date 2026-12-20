// Review T-111 p04 L-1: checkImageFile reported every open() failure as "no-such-file" and logged nothing. Only a missing path
// (ENOENT, ENOTDIR) is "no-such-file" now; any other error (ELOOP from O_NOFOLLOW on a symlink, EMFILE, ...) is "open-failed"
// and its errno code (never the path) is logged.
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from '../../../../src/main/logging/logger';
import { checkImageFile } from '../../../../src/main/media/image-file-check';
import { solidPng } from '../../../support/png-fixture';

let dir = '';
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-imgopen-')))));
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('checkImageFile open errors', () => {
  it('test_checkImageFile_symlink_ELOOP_is_open_failed_and_logs_the_code', async () => {
    // Arrange: a real picture behind a symlink; O_NOFOLLOW refuses it with ELOOP
    const real = join(dir, 'real.png');
    writeFileSync(real, solidPng(2, 2, [0, 0, 255, 255]));
    const link = join(dir, 'link.png');
    symlinkSync(real, link);
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    // Act
    const r = await checkImageFile(link, 'png');
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', details: { reason: 'open-failed' } } });
    expect(warn).toHaveBeenCalledWith(expect.any(String), { code: 'ELOOP' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(dir); // the path never reaches the log
  });

  it('test_checkImageFile_missing_path_ENOENT_ENOTDIR_is_no_such_file', async () => {
    // Arrange: a name that does not exist, and one below a regular file
    const parentFile = join(dir, 'file.png');
    writeFileSync(parentFile, solidPng(2, 2, [0, 0, 255, 255]));
    // Act
    const results = [await checkImageFile(join(dir, 'gone.png'), 'png'), await checkImageFile(join(parentFile, 'x.png'), 'png')];
    // Assert
    for (const r of results) expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', details: { reason: 'no-such-file' } } });
  });

  it('test_checkImageFile_readable_picture_passes', async () => {
    // Arrange: control
    const path = join(dir, 'ok.png');
    writeFileSync(path, solidPng(2, 2, [0, 0, 255, 255]));
    // Act
    const r = await checkImageFile(path, 'png');
    // Assert
    expect(r.ok).toBe(true);
  });
});
