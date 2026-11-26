import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { realAtomicFs, writeFileAtomic } from '../../../../src/main/project/atomic-write';
import type { AtomicFs } from '../../../../src/main/project/atomic-write';
import { mapIoError } from '../../../../src/main/project/io-errors';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-atomic-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const errno = (code: string): NodeJS.ErrnoException => Object.assign(new Error(code), { code });
const partFiles = (): string[] => readdirSync(dir).filter((n) => n.endsWith('.part'));

describe('atomicWrite', () => {
  it('test_atomicWrite_new_file_has_exact_content_and_no_part_file_left', async () => {
    // Arrange
    const target = join(dir, 'a.beto.json');
    // Act
    await writeFileAtomic(target, '{"a":1}');
    // Assert
    expect(readFileSync(target, 'utf8')).toBe('{"a":1}');
    expect(partFiles()).toEqual([]);
  });

  it('test_atomicWrite_crash_before_rename_keeps_old_file', async () => {
    // Arrange: an existing file and a rename that fails like a crash right before the swap
    const target = join(dir, 'a.beto.json');
    writeFileSync(target, 'OLD');
    const fs: AtomicFs = { ...realAtomicFs, rename: async () => { throw errno('EIO'); } };
    // Act
    const result = writeFileAtomic(target, 'NEW', { fs });
    // Assert: old bytes intact, temp sibling cleaned up
    await expect(result).rejects.toMatchObject({ code: 'EIO' });
    expect(readFileSync(target, 'utf8')).toBe('OLD');
    expect(partFiles()).toEqual([]);
  });

  it('test_atomicWrite_enospc_maps_DISK_FULL', async () => {
    // Arrange: the temp file cannot take the data
    const target = join(dir, 'a.beto.json');
    writeFileSync(target, 'OLD');
    const fs: AtomicFs = {
      ...realAtomicFs,
      open: async (p, flags, mode) => {
        const h = await realAtomicFs.open(p, flags, mode);
        return { writeFile: async () => { throw errno('ENOSPC'); }, sync: () => h.sync(), close: () => h.close() };
      },
    };
    // Act
    const err: unknown = await writeFileAtomic(target, 'NEW', { fs }).catch((e: unknown) => e);
    // Assert
    const mapped = mapIoError(err);
    expect(mapped).toMatchObject({ ok: false, error: { code: 'DISK_FULL', retryable: true } });
    expect(readFileSync(target, 'utf8')).toBe('OLD');
    expect(partFiles()).toEqual([]);
  });

  it('test_ioErrors_eacces_maps_IO_PERMISSION_DENIED_and_unknown_maps_INTERNAL', () => {
    expect(mapIoError(errno('EACCES'))).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(mapIoError(errno('EROFS'))).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(mapIoError(errno('ELOOP'))).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'ELOOP' } } });
    expect(mapIoError(new Error('boom'))).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
  });

  it('test_atomicWrite_planted_symlink_at_the_temp_name_is_not_followed', async () => {
    // Arrange: an attacker pre-created `<target>.fixed.part -> victim`; the first suffix is the predictable one
    const target = join(dir, 'a.beto.json');
    const victim = join(dir, 'victim.txt');
    writeFileSync(victim, 'precious');
    symlinkSync(victim, `${target}.fixed.part`);
    const suffixes = ['fixed', 'second'];
    // Act
    await writeFileAtomic(target, 'NEW', { suffix: () => suffixes.shift() ?? 'extra' });
    // Assert: O_EXCL|O_NOFOLLOW refused the link, the retry used a fresh name, the victim is untouched
    expect(readFileSync(victim, 'utf8')).toBe('precious');
    expect(readFileSync(target, 'utf8')).toBe('NEW');
  });

  it('test_atomicWrite_target_that_is_a_symlink_is_replaced_not_written_through', async () => {
    // Arrange
    const victim = join(dir, 'victim.txt');
    writeFileSync(victim, 'precious');
    const target = join(dir, 'a.beto.json');
    symlinkSync(victim, target);
    // Act
    await writeFileAtomic(target, 'NEW');
    // Assert
    expect(readFileSync(victim, 'utf8')).toBe('precious');
    expect(readFileSync(target, 'utf8')).toBe('NEW');
  });

  it('test_atomicWrite_exclusive_refuses_to_replace_an_existing_file', async () => {
    // Arrange
    const target = join(dir, 'a.v1.bak.json');
    writeFileSync(target, 'FIRST');
    // Act
    const err: unknown = await writeFileAtomic(target, 'SECOND', { exclusive: true }).catch((e: unknown) => e);
    // Assert
    expect(err).toMatchObject({ code: 'EEXIST' });
    expect(readFileSync(target, 'utf8')).toBe('FIRST');
    expect(partFiles()).toEqual([]);
    expect(existsSync(target)).toBe(true);
  });

  it('test_atomicWrite_directory_sync_failure_after_the_rename_does_not_report_the_write_as_failed_L3', async () => {
    // Arrange: the new content is already published when fsync(dir) fails
    const target = join(dir, 'a.beto.json');
    writeFileSync(target, 'OLD');
    const fs: AtomicFs = { ...realAtomicFs, syncDir: async () => { throw errno('EIO'); } };
    // Act
    await expect(writeFileAtomic(target, 'NEW', { fs })).resolves.toBeUndefined();
    // Assert
    expect(readFileSync(target, 'utf8')).toBe('NEW');
    expect(partFiles()).toEqual([]);
  });

  it('test_atomicWrite_exclusive_temp_unlink_failure_after_the_link_does_not_report_failure_L3', async () => {
    const target = join(dir, 'a.v1.bak.json');
    const fs: AtomicFs = { ...realAtomicFs, unlink: async () => { throw errno('EIO'); } };
    await expect(writeFileAtomic(target, 'BAK', { exclusive: true, fs })).resolves.toBeUndefined();
    expect(readFileSync(target, 'utf8')).toBe('BAK');
  });
});
