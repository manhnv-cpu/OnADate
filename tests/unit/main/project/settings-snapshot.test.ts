// getSettingsSnapshot / onSettingsChanged: the interface P04 reads settings through (sync, no await on the hot path).
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS, configureSettings, createSettingsStore, getSettingsSnapshot, onSettingsChanged, writeSettings,
} from '../../../../src/main/settings/settings-store';
import { log } from '../../../../src/main/logging/logger';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-snap-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('settings snapshot', () => {
  it('test_settings_snapshot_before_any_file_is_the_defaults', () => {
    expect(createSettingsStore(join(dir, 's.json')).snapshot()).toEqual(DEFAULT_SETTINGS);
  });

  it('test_settings_snapshot_is_loaded_from_an_existing_file_at_creation', () => {
    writeFileSync(join(dir, 's.json'), JSON.stringify({ ...DEFAULT_SETTINGS, cacheLimitBytes: 1234, locale: 'en' }));
    expect(createSettingsStore(join(dir, 's.json')).snapshot()).toEqual({ ...DEFAULT_SETTINGS, cacheLimitBytes: 1234, locale: 'en' });
  });

  it('test_settings_snapshot_of_a_corrupt_file_is_the_defaults', () => {
    writeFileSync(join(dir, 's.json'), '{ nope');
    expect(createSettingsStore(join(dir, 's.json')).snapshot()).toEqual(DEFAULT_SETTINGS);
  });

  it('test_settings_snapshot_follows_every_successful_write_and_is_a_copy', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    await store.write({ autosaveIntervalSec: 7 });
    expect(store.snapshot().autosaveIntervalSec).toBe(7);
    const copy = store.snapshot();
    copy.autosaveIntervalSec = 1;
    expect(store.snapshot().autosaveIntervalSec).toBe(7);
  });

  it('test_settings_snapshot_ignores_a_rejected_write', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    await store.write({ autosaveIntervalSec: 7 });
    await store.write({ autosaveIntervalSec: 99 });
    expect(store.snapshot().autosaveIntervalSec).toBe(7);
  });
});

describe('settings change listeners', () => {
  it('test_settings_onChange_listener_gets_the_new_settings_after_a_successful_write_only', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    const seen: number[] = [];
    store.onChange((s) => seen.push(s.autosaveIntervalSec));
    await store.write({ autosaveIntervalSec: 5 });
    await store.write({ autosaveIntervalSec: 99 }); // rejected: no call
    await store.write({ autosaveIntervalSec: 6 });
    expect(seen).toEqual([5, 6]);
  });

  it('test_settings_onChange_unsubscribe_stops_calls_and_a_throwing_listener_does_not_break_the_write', async () => {
    const store = createSettingsStore(join(dir, 's.json'));
    const calls: number[] = [];
    const off = store.onChange((s) => void calls.push(s.autosaveIntervalSec));
    store.onChange(() => { throw new Error('listener bug'); });
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    expect((await store.write({ autosaveIntervalSec: 5 })).ok).toBe(true);
    off();
    expect((await store.write({ autosaveIntervalSec: 6 })).ok).toBe(true);
    expect(calls).toEqual([5]);
    warn.mockRestore();
  });

  it('test_settings_module_level_snapshot_and_listeners_follow_configureSettings_and_writeSettings', async () => {
    // Arrange: before configure the snapshot is the defaults; a listener registered early survives configure
    const seen: string[] = [];
    const off = onSettingsChanged((s) => void seen.push(s.locale));
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, cacheLimitBytes: 99 }));
    // Act
    configureSettings(dir);
    expect(getSettingsSnapshot().cacheLimitBytes).toBe(99);
    const written = await writeSettings({ locale: 'en' });
    // Assert
    expect(written.ok).toBe(true);
    expect(getSettingsSnapshot().locale).toBe('en');
    expect(seen).toEqual(['en']);
    off();
    await writeSettings({ locale: 'vi' });
    expect(seen).toEqual(['en']);
    expect(getSettingsSnapshot().locale).toBe('vi');
  });
});
