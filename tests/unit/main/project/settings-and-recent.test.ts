import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRecentProjects } from '../../../../src/main/settings/recent-projects';
import { DEFAULT_SETTINGS, createSettingsStore } from '../../../../src/main/settings/settings-store';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-settings-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('settings', () => {
  it('test_settings_missing_file_returns_defaults', async () => {
    expect(await createSettingsStore(join(dir, 's.json')).read()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({ schemaVersion: 1, locale: 'vi', cacheLimitBytes: 21474836480, autosaveIntervalSec: 20, defaultQuality: 1 });
  });

  it('test_settings_corrupt_file_resets_defaults', async () => {
    // Arrange
    const file = join(dir, 's.json');
    writeFileSync(file, '{ not json');
    const store = createSettingsStore(file);
    // Act + Assert: reading never throws on a damaged file; the next write replaces it
    expect(await store.read()).toEqual(DEFAULT_SETTINGS);
    const written = await store.write({ locale: 'en' });
    expect(written).toEqual({ ok: true, data: { ...DEFAULT_SETTINGS, locale: 'en' } });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ ...DEFAULT_SETTINGS, locale: 'en' });
  });

  it('test_settings_file_with_one_bad_field_keeps_the_valid_fields', async () => {
    const file = join(dir, 's.json');
    writeFileSync(file, JSON.stringify({ ...DEFAULT_SETTINGS, locale: 'en', autosaveIntervalSec: 999, extra: 1 }));
    expect(await createSettingsStore(file).read()).toEqual({ ...DEFAULT_SETTINGS, locale: 'en' });
  });

  it('test_settings_set_then_get_round_trips_and_merges_with_existing', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    await store.write({ autosaveIntervalSec: 5 });
    await store.write({ defaultQuality: 2 });
    expect(await store.read()).toEqual({ ...DEFAULT_SETTINGS, autosaveIntervalSec: 5, defaultQuality: 2 });
  });

  it.each([[{ autosaveIntervalSec: 31 }], [{ autosaveIntervalSec: 0 }], [{ autosaveIntervalSec: 1.5 }], [{ locale: 'fr' }], [{ cacheLimitBytes: -1 }], [{ defaultQuality: 3 }], [{ unknown: 1 }], [{ schemaVersion: 2 }]])(
    'test_settings_set_invalid_%j_returns_VALIDATION_ERROR_and_keeps_file',
    async (patch) => {
      // Arrange
      const file = join(dir, 's.json');
      const store = createSettingsStore(file);
      await store.write({ autosaveIntervalSec: 7 });
      const before = readFileSync(file, 'utf8');
      // Act
      const result = await store.write(patch);
      // Assert
      expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
      expect(readFileSync(file, 'utf8')).toBe(before);
    },
  );

  it('test_settings_set_autosave_over_30_returns_VALIDATION_ERROR', async () => {
    expect(await createSettingsStore(join(dir, 's.json')).write({ autosaveIntervalSec: 31 })).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  });

  it('test_settings_concurrent_writes_both_land', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    await Promise.all([store.write({ autosaveIntervalSec: 9 }), store.write({ locale: 'en' })]);
    expect(await store.read()).toEqual({ ...DEFAULT_SETTINGS, autosaveIntervalSec: 9, locale: 'en' });
    expect(readdirSync(dir)).toEqual(['s.json']);
  });
});

describe('recent', () => {
  const touch = (name: string): string => {
    const p = join(dir, name);
    writeFileSync(p, '{}');
    return p;
  };

  it('test_recent_add_then_list_returns_newest_first_with_exists_true', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    const a = touch('a.beto.json');
    const b = touch('b.beto.json');
    await recent.add(a, 'A');
    await recent.add(b, 'B');
    await recent.add(a, 'A renamed'); // reopening moves it to the front, no duplicate
    const list = await recent.list();
    expect(list.map((i) => [i.path, i.name, i.exists])).toEqual([[a, 'A renamed', true], [b, 'B', true]]);
    expect(Number.isNaN(Date.parse(list[0]?.lastOpenedAt ?? ''))).toBe(false);
  });

  it('test_recent_list_marks_deleted_file_exists_false', async () => {
    // Arrange (AC-041): 3 projects, one deleted from disk
    const recent = createRecentProjects(join(dir, 'recent.json'));
    const paths = ['a', 'b', 'c'].map((n) => touch(`${n}.beto.json`));
    for (const p of paths) await recent.add(p, p);
    rmSync(paths[1] ?? '');
    // Act
    const list = await recent.list();
    // Assert
    expect(Object.fromEntries(list.map((i) => [i.path, i.exists]))).toEqual({ [paths[0] ?? '']: true, [paths[1] ?? '']: false, [paths[2] ?? '']: true });
  });

  it('test_recent_list_a_directory_or_dangling_link_counts_as_not_existing', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    symlinkSync(join(dir, 'nowhere'), join(dir, 'dangling.beto.json'));
    await recent.add(join(dir, 'dangling.beto.json'), 'd');
    await recent.add(dir, 'dir');
    expect((await recent.list()).map((i) => i.exists)).toEqual([false, false]);
  });

  it('test_recent_list_capped_20', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    for (let i = 0; i < 25; i++) await recent.add(touch(`p${i}.beto.json`), `P${i}`);
    const list = await recent.list();
    expect(list).toHaveLength(20);
    expect(list[0]?.name).toBe('P24');
    expect(list[19]?.name).toBe('P5');
    expect(JSON.parse(readFileSync(join(dir, 'recent.json'), 'utf8')).items).toHaveLength(20);
  });

  it('test_recent_remove_drops_only_that_entry_and_unknown_path_is_a_noop', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    const a = touch('a.beto.json');
    const b = touch('b.beto.json');
    await recent.add(a, 'A');
    await recent.add(b, 'B');
    await recent.remove(a);
    await recent.remove('/not/in/list.beto.json');
    expect((await recent.list()).map((i) => i.path)).toEqual([b]);
    expect(await recent.has(a)).toBe(false);
    expect(await recent.has(b)).toBe(true);
  });

  it('test_recent_corrupt_file_is_an_empty_list_and_bad_entries_are_dropped', async () => {
    const file = join(dir, 'recent.json');
    writeFileSync(file, '[[[');
    expect(await createRecentProjects(file).list()).toEqual([]);
    const ok = touch('ok.beto.json');
    writeFileSync(file, JSON.stringify({ schemaVersion: 1, items: [{ path: ok, name: 'ok', lastOpenedAt: '2026-11-14T00:00:00.000Z' }, { path: 'relative', name: 'x', lastOpenedAt: 'y' }, 7, { path: ok }] }));
    expect((await createRecentProjects(file).list()).map((i) => i.path)).toEqual([ok]);
  });

  it('test_recent_has_trusts_only_stored_entries_not_arbitrary_paths', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    await recent.add(touch('a.beto.json'), 'A');
    expect(await recent.has(join(dir, 'other.beto.json'))).toBe(false);
  });

  it('test_recent_concurrent_adds_all_land', async () => {
    const recent = createRecentProjects(join(dir, 'recent.json'));
    await Promise.all(['a', 'b', 'c'].map((n) => recent.add(touch(`${n}.beto.json`), n)));
    expect(await recent.list()).toHaveLength(3);
    expect(readdirSync(dir).filter((n) => n.endsWith('.part'))).toEqual([]);
  });

  it('test_recent_add_when_the_list_cannot_be_read_keeps_the_file_and_reports_the_error_M4', async () => {
    // Arrange: a good list that becomes unreadable (EACCES): one transient error must not replace 3 entries with 1
    const file = join(dir, 'recent.json');
    const recent = createRecentProjects(file);
    for (const n of ['a', 'b', 'c']) await recent.add(touch(`${n}.beto.json`), n);
    const before = readFileSync(file, 'utf8');
    chmodSync(file, 0o000);
    try {
      // Act
      const added = recent.add(touch('d.beto.json'), 'd');
      // Assert
      await expect(added).rejects.toMatchObject({ code: 'EACCES' });
      expect(await recent.list()).toEqual([]); // display falls back to empty, nothing is written
      expect(await recent.has(join(dir, 'a.beto.json'))).toBe(false);
    } finally {
      chmodSync(file, 0o644);
    }
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect((await recent.list()).map((i) => i.name)).toEqual(['c', 'b', 'a']);
  });

  it('test_recent_corrupt_file_is_moved_aside_before_the_next_add_overwrites_it_M4', async () => {
    const file = join(dir, 'recent.json');
    writeFileSync(file, '[[[ damaged');
    const recent = createRecentProjects(file);
    await recent.add(touch('a.beto.json'), 'A');
    expect(readFileSync(`${file}.corrupt`, 'utf8')).toBe('[[[ damaged');
    expect(existsSync(file)).toBe(true);
    expect((await recent.list()).map((i) => i.name)).toEqual(['A']);
  });
});
