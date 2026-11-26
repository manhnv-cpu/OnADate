// Audit S-04 / review tech debt: at startup no export can be running, so every entry of export-tmp is a leftover of a crash.
// The folder itself stays; nothing outside it is touched (the hidden `.part` files next to user outputs are not chased).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sweepExportTmp } from '../../../../src/main/export/export-tmp-sweep';

let root: string;
let exportTmp: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-sweep-')));
  exportTmp = join(root, 'export-tmp');
  mkdirSync(exportTmp);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('sweepExportTmp', () => {
  it('test_sweepExportTmp_removes_every_entry_and_keeps_the_folder', async () => {
    // Arrange: a crashed export's dir with files, a nested dir and a stray file
    const left = join(exportTmp, 'export-AbCdEf');
    mkdirSync(join(left, 'nested'), { recursive: true });
    writeFileSync(join(left, 'seg-0000.mp4'), 'x');
    writeFileSync(join(left, 'nested', 'a.png'), 'x');
    writeFileSync(join(exportTmp, 'stray.txt'), 'x');
    // Act
    const removed = await sweepExportTmp(exportTmp);
    // Assert
    expect(removed).toBe(2);
    expect(existsSync(exportTmp)).toBe(true);
    expect(readdirSync(exportTmp)).toEqual([]);
  });

  it('test_sweepExportTmp_symlink_entry_is_removed_without_touching_its_target', async () => {
    // Arrange: a link inside export-tmp pointing at a user folder
    const precious = join(root, 'precious');
    mkdirSync(precious);
    writeFileSync(join(precious, 'keep.txt'), 'keep');
    symlinkSync(precious, join(exportTmp, 'export-link'));
    // Act
    await sweepExportTmp(exportTmp);
    // Assert
    expect(readdirSync(exportTmp)).toEqual([]);
    expect(readdirSync(precious)).toEqual(['keep.txt']);
  });

  it('test_sweepExportTmp_root_that_is_a_symlink_is_not_followed_and_its_target_is_untouched', async () => {
    // Arrange: export-tmp itself replaced by a link to a user folder holding files
    const precious = join(root, 'precious');
    mkdirSync(precious);
    writeFileSync(join(precious, 'keep.txt'), 'keep');
    rmSync(exportTmp, { recursive: true, force: true });
    symlinkSync(precious, exportTmp);
    const log = { warn: vi.fn() };
    // Act
    const removed = await sweepExportTmp(exportTmp, { log });
    // Assert: nothing removed, the target keeps its files, the log carries an errno-shaped code only
    expect(removed).toBe(0);
    expect(readdirSync(precious)).toEqual(['keep.txt']);
    expect(log.warn).toHaveBeenCalledTimes(1);
    const meta = log.warn.mock.calls[0]?.[1] as { code: string };
    expect(meta.code).toMatch(/^E[A-Z0-9_]{1,30}$/);
    expect(JSON.stringify(log.warn.mock.calls[0])).not.toContain(precious);
  });

  it('test_sweepExportTmp_missing_folder_is_not_an_error', async () => {
    // Arrange + Act + Assert
    await expect(sweepExportTmp(join(root, 'nope'))).resolves.toBe(0);
  });

  it('test_sweepExportTmp_one_entry_that_cannot_be_removed_is_logged_by_code_and_the_rest_still_go', async () => {
    // Arrange
    writeFileSync(join(exportTmp, 'a'), 'x');
    writeFileSync(join(exportTmp, 'b'), 'x');
    const log = { warn: vi.fn() };
    const remove = vi.fn(async (p: string) => {
      if (p.endsWith('a')) throw Object.assign(new Error(`EBUSY ${p}`), { code: 'EBUSY' });
      rmSync(p, { recursive: true, force: true });
    });
    // Act
    const removed = await sweepExportTmp(exportTmp, { log, remove });
    // Assert
    expect(removed).toBe(1);
    expect(readdirSync(exportTmp)).toEqual(['a']);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0]?.[1]).toEqual({ code: 'EBUSY' });
  });
});
