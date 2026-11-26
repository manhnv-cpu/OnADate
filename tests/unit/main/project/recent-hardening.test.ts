// Fix round 2: S-04 (name length), R3 (list schemaVersion), S-03 (recent:remove result), moved-aside copies.
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from '../../../../src/main/logging/logger';
import { createRecentProjects, removeRecentResult } from '../../../../src/main/settings/recent-projects';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-recent-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const touch = (name: string): string => {
  const p = join(dir, name);
  writeFileSync(p, '{}');
  return p;
};

describe('recent hardening', () => {
  it('test_recent_add_truncates_a_huge_name_so_the_file_stays_under_the_read_cap_S04', async () => {
    // Arrange: a 1.5 MB project name
    const file = join(dir, 'recent.json');
    const recent = createRecentProjects(file);
    const keep = touch('keep.beto.json');
    await recent.add(keep, 'keep');
    // Act
    await recent.add(touch('huge.beto.json'), 'n'.repeat(1_500_000));
    // Assert: the list is still readable, both entries survive, the stored name is short
    expect(statSync(file).size).toBeLessThan(10_000);
    const list = await recent.list();
    expect(list.map((i) => i.name.length)).toEqual([256, 4]);
    expect(existsSync(`${file}.corrupt`)).toBe(false);
  });

  it('test_recent_second_damaged_file_does_not_replace_the_first_moved_aside_copy_S04', async () => {
    const file = join(dir, 'recent.json');
    const recent = createRecentProjects(file);
    writeFileSync(file, 'FIRST damage');
    await recent.add(touch('a.beto.json'), 'A');
    writeFileSync(file, 'SECOND damage');
    await recent.add(touch('b.beto.json'), 'B');
    expect(readFileSync(`${file}.corrupt`, 'utf8')).toBe('FIRST damage');
  });

  it('test_recent_list_from_a_newer_version_is_kept_aside_not_overwritten_R3', async () => {
    // Arrange: a list written by a newer app
    const file = join(dir, 'recent.json');
    const newer = JSON.stringify({ schemaVersion: 2, items: [{ path: touch('a.beto.json'), name: 'A', lastOpenedAt: '2026-11-14T00:00:00.000Z', extra: 1 }] });
    writeFileSync(file, newer);
    const recent = createRecentProjects(file);
    // Act
    expect(await recent.list()).toEqual([]); // not understood, so not shown
    await recent.add(touch('b.beto.json'), 'B');
    // Assert: the newer list survives byte for byte, the live list is a fresh v1
    expect(readFileSync(`${file}.v2.bak`, 'utf8')).toBe(newer);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ schemaVersion: 1, items: [{ name: 'B' }] });
  });

  it('test_recent_list_without_a_schemaVersion_is_treated_as_unknown_and_kept_aside_R3', async () => {
    const file = join(dir, 'recent.json');
    writeFileSync(file, JSON.stringify({ items: [] }));
    await createRecentProjects(file).add(touch('a.beto.json'), 'A');
    expect(existsSync(`${file}.corrupt`)).toBe(true);
  });

  it('test_recent_removeRecentResult_maps_a_failure_to_a_typed_error_and_logs_errno_only_S03', async () => {
    // Arrange
    const failing = { remove: async () => { throw Object.assign(new Error("EACCES: open '/Users/jane-doe/x'"), { code: 'EACCES' }); } };
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    // Act
    const result = await removeRecentResult(failing, '/a.beto.json');
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('jane-doe');
    expect(warn).toHaveBeenCalledWith('recent:remove failed', { reason: 'EACCES' });
    warn.mockRestore();
  });

  it('test_recent_removeRecentResult_success_returns_an_empty_ok', async () => {
    const removed: string[] = [];
    const result = await removeRecentResult({ remove: async (p: string) => void removed.push(p) }, '/a.beto.json');
    expect(result.ok).toBe(true);
    expect(removed).toEqual(['/a.beto.json']);
  });
});
