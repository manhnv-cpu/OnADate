// Fix round 3: L2 (settings-ipc binding of recent:remove), L4 (snapshot before configure), L5 (failed write changes nothing).
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, createSettingsStore, getSettingsSnapshot } from '../../../../src/main/settings/settings-store';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-set3-')))));
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('L4 the snapshot before configureSettings', () => {
  it('test_settings_getSettingsSnapshot_before_configureSettings_returns_the_defaults_L4', () => {
    // Arrange/Act: this file never calls configureSettings, so the module-level store is still unset
    const first = getSettingsSnapshot();
    first.locale = 'en';
    // Assert: defaults, and a copy (editing it cannot change the next call)
    expect(getSettingsSnapshot()).toEqual({ schemaVersion: 1, locale: 'vi', cacheLimitBytes: 21474836480, autosaveIntervalSec: 20, defaultQuality: 1 });
    expect(getSettingsSnapshot()).not.toBe(DEFAULT_SETTINGS);
  });
});

describe('L5 a failed write changes neither the snapshot nor the listeners', () => {
  it('test_settings_write_that_fails_on_disk_keeps_the_snapshot_and_calls_no_listener_L5', async () => {
    // Arrange: a directory sits where settings.json should be, so the atomic rename fails
    const file = join(dir, 's.json');
    const store = createSettingsStore(file);
    await store.write({ autosaveIntervalSec: 7 });
    rmSync(file);
    mkdirSync(join(file, 'blocker'), { recursive: true });
    const seen: unknown[] = [];
    store.onChange((s) => seen.push(s));
    // Act
    const result = await store.write({ autosaveIntervalSec: 9 });
    // Assert
    expect(result.ok).toBe(false);
    expect(store.snapshot().autosaveIntervalSec).toBe(7);
    expect(seen).toEqual([]);
  });
});

describe('L2 recent:remove is bound through removeRecentResult', () => {
  const handlers = new Map<string, (req: { path: string }) => Promise<unknown>>();
  beforeEach(() => {
    handlers.clear();
    vi.resetModules();
    vi.doMock('../../../../src/main/ipc/ipc-router', () => ({ registerHandler: (c: string, h: never) => void handlers.set(c, h) }));
    vi.doMock('../../../../src/main/paths/app-paths', () => ({ appPaths: () => ({ userData: dir }) }));
  });
  afterEach(() => void vi.doUnmock('../../../../src/main/ipc/ipc-router'));

  it('test_settingsIpc_recent_remove_returns_a_typed_error_when_the_list_is_unreadable_L2', async () => {
    // Arrange: the list exists but cannot be read (EACCES), so remove must fail without throwing across IPC
    const list = join(dir, 'recent-projects.json');
    writeFileSync(list, JSON.stringify({ schemaVersion: 1, items: [] }));
    chmodSync(list, 0o000);
    (await import('../../../../src/main/settings/settings-ipc')).registerSettingsIpc();
    // Act
    const result = await handlers.get('recent:remove')?.({ path: join(dir, 'a.beto.json') });
    chmodSync(list, 0o600);
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });

  it('test_settingsIpc_recent_remove_removes_the_entry_and_returns_ok_L2', async () => {
    const project = join(dir, 'a.beto.json');
    writeFileSync(project, '{}');
    writeFileSync(join(dir, 'recent-projects.json'), JSON.stringify({ schemaVersion: 1, items: [{ path: project, name: 'A', lastOpenedAt: '2026-11-14T00:00:00.000Z' }] }));
    (await import('../../../../src/main/settings/settings-ipc')).registerSettingsIpc();
    expect(await handlers.get('recent:remove')?.({ path: project })).toEqual({ ok: true, data: {} });
    expect(await handlers.get('recent:list')?.({ path: '' })).toEqual({ ok: true, data: [] });
  });
});
