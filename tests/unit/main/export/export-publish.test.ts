// finalizeExportOutput with `link` injected: the volumes without hard links (review M-1) and a part that cannot be removed after a
// successful link (review L-5). Real files in a temp folder; only `link`/`unlink` are replaced to make the volume misbehave.
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finalizeExportOutput } from '../../../../src/main/export/export-publish';
import type { PublishOps } from '../../../../src/main/export/export-publish';

const logged: { msg: string; meta?: Record<string, unknown> }[] = [];
vi.mock('../../../../src/main/logging/logger', () => ({
  log: { info: vi.fn(), warn: (msg: string, meta?: Record<string, unknown>) => void logged.push({ msg, meta }), error: (msg: string, meta?: Record<string, unknown>) => void logged.push({ msg, meta }) },
}));

let dir: string;
beforeEach(() => {
  logged.length = 0;
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-publish-')));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const errno = (code: string): Error => Object.assign(new Error(`${code} at /Users/secret/file.mp4`), { code });
const failingLink = (code: string): PublishOps & { link: ReturnType<typeof vi.fn> } => ({ link: vi.fn(async () => Promise.reject(errno(code))), unlink: vi.fn(async () => undefined) });
function part(): string {
  const p = join(dir, '.out.beto-aaaaaaaaaaaa.part.mp4');
  writeFileSync(p, 'new video');
  return p;
}

describe('finalizeExportOutput without hard links', () => {
  it.each(['ENOTSUP', 'EPERM', 'EXDEV', 'ENOSYS', 'EOPNOTSUPP'])('test_finalizeExportOutput_link_not_supported_and_no_target_publishes_by_rename (%s)', async (code) => {
    // Arrange
    const ops = failingLink(code);
    const p = part();
    const target = join(dir, 'out.mp4');
    // Act
    const r = await finalizeExportOutput(p, target, [], false, ops);
    // Assert
    expect(ops.link).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ ok: true, data: {} });
    expect(readFileSync(target, 'utf8')).toBe('new video');
    expect(existsSync(p)).toBe(false);
  });

  it('test_finalizeExportOutput_link_not_supported_and_a_target_exists_returns_exists_target_unchanged', async () => {
    // Arrange
    const ops = failingLink('ENOTSUP');
    const p = part();
    const target = join(dir, 'out.mp4');
    writeFileSync(target, 'the user made this');
    // Act
    const r = await finalizeExportOutput(p, target, [], false, ops);
    // Assert
    expect(ops.link).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'exists' } } });
    expect(readFileSync(target, 'utf8')).toBe('the user made this');
    expect(existsSync(p)).toBe(false);
  });

  it('test_finalizeExportOutput_link_denied_returns_IO_PERMISSION_DENIED_and_removes_the_part', async () => {
    // Arrange
    const ops = failingLink('EACCES');
    const p = part();
    const target = join(dir, 'out.mp4');
    // Act
    const r = await finalizeExportOutput(p, target, [], false, ops);
    // Assert: a fixed message, no path, nothing published, nothing left behind
    expect(ops.link).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(JSON.stringify(r)).not.toContain('/Users/secret');
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe('finalizeExportOutput after a successful link', () => {
  it('test_finalizeExportOutput_part_cannot_be_unlinked_after_link_still_reports_done_and_logs_a_code', async () => {
    // Arrange: the hard link was made, so the output exists; removing the extra name then fails
    const ops: PublishOps = { link: async (a, b) => (await import('node:fs/promises')).link(a, b), unlink: vi.fn(async () => Promise.reject(errno('EIO'))) };
    const p = part();
    const target = join(dir, 'out.mp4');
    // Act
    const r = await finalizeExportOutput(p, target, [], false, ops);
    // Assert
    expect(r).toEqual({ ok: true, data: {} });
    expect(readFileSync(target, 'utf8')).toBe('new video');
    expect(ops.unlink).toHaveBeenCalledTimes(1);
    expect(logged).toHaveLength(1);
    expect(logged[0]?.meta).toEqual({ code: 'EIO' });
  });
});
