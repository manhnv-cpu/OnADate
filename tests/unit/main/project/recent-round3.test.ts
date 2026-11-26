// Fix round 3: N-02 (clamp cost), L3 (read-side clamp), L7 (a file that cannot be moved aside is never overwritten).
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from '../../../../src/main/logging/logger';
import { createRecentProjects } from '../../../../src/main/settings/recent-projects';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-recent3-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const touch = (name: string): string => (writeFileSync(join(dir, name), '{}'), join(dir, name));

describe('N-02 the name is bounded before it is spread', () => {
  it('test_recent_add_clamps_a_huge_name_without_spreading_it_N02', async () => {
    // Arrange: 20M characters (the auditor measured +140 MiB heap and >100 ms for 16M with a full spread)
    const recent = createRecentProjects(join(dir, 'recent.json'));
    const file = touch('a.beto.json');
    const name = 'n'.repeat(20_000_000);
    // Act
    const t0 = performance.now();
    await recent.add(file, name);
    const ms = performance.now() - t0;
    // Assert: stored name is 256 chars; threshold 50 ms (the add also writes a small file)
    expect((await recent.list())[0]?.name.length).toBe(256);
    expect(ms).toBeLessThan(50);
  });

  it('test_recent_add_clamps_astral_names_to_256_code_points_and_drops_a_split_surrogate_N02', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    await recent.add(touch('a.beto.json'), '😀'.repeat(400));
    await recent.add(touch('b.beto.json'), `${'x'.repeat(511)}😀`);
    const [b, a] = await recent.list();
    expect([...(a?.name ?? '')]).toHaveLength(256);
    expect(b?.name).toBe('x'.repeat(256));
  });
});

describe('L3 the name is clamped when the list is read', () => {
  it('test_recent_list_clamps_an_oversized_name_found_in_the_file_L3', async () => {
    // Arrange: a list written by something else, 100 KB name, still under the 1 MiB read cap
    const file = join(dir, 'recent.json');
    const entry = { path: touch('a.beto.json'), name: 'z'.repeat(100_000), lastOpenedAt: '2026-11-14T00:00:00.000Z' };
    writeFileSync(file, JSON.stringify({ schemaVersion: 1, items: [entry] }));
    // Act
    const list = await createRecentProjects(file).list();
    // Assert
    expect(list[0]?.name).toBe('z'.repeat(256));
  });
});

describe('L7 a damaged list that cannot be moved aside is not overwritten', () => {
  const exdev = (): Error => Object.assign(new Error("EXDEV: cross-device link, rename '/Users/jane-doe/recent.json'"), { code: 'EXDEV' });

  it('test_recent_add_when_the_damaged_file_cannot_be_moved_aside_fails_and_keeps_the_file_L7', async () => {
    // Arrange
    const file = join(dir, 'recent.json');
    writeFileSync(file, 'DAMAGED but precious');
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    const recent = createRecentProjects(file, { rename: async () => { throw exdev(); } });
    // Act
    await expect(recent.add(touch('a.beto.json'), 'A')).rejects.toMatchObject({ code: 'EXDEV' });
    // Assert: bytes intact, errno logged without the path, display fails closed
    expect(readFileSync(file, 'utf8')).toBe('DAMAGED but precious');
    expect(await recent.list()).toEqual([]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('jane-doe');
    expect(warn).toHaveBeenCalledWith('recent list could not be moved aside', { reason: 'EXDEV' });
    warn.mockRestore();
  });

  it('test_recent_remove_when_the_damaged_file_cannot_be_moved_aside_fails_and_keeps_the_file_L7', async () => {
    const file = join(dir, 'recent.json');
    writeFileSync(file, 'DAMAGED but precious');
    const recent = createRecentProjects(file, { rename: async () => { throw exdev(); } });
    await expect(recent.remove(join(dir, 'a.beto.json'))).rejects.toMatchObject({ code: 'EXDEV' });
    expect(readFileSync(file, 'utf8')).toBe('DAMAGED but precious');
  });
});
