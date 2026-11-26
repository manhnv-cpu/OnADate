// Re-audit R1-03: AppSettings.cacheLimitBytes had no upper bound, so 2^53 switched eviction off. It is clamped in main
// (the IPC schema is frozen until contract v3, owner decision D2). The ceiling is a PM default, not an owner decision.
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_CACHE_LIMIT_BYTES, createSettingsStore } from '../../../../src/main/settings/settings-store';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-limit-clamp-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('cacheLimit clamp', () => {
  it('test_settings_cacheLimitBytes_above_one_TiB_is_clamped_on_write_and_in_the_snapshot', async () => {
    // Arrange
    const store = createSettingsStore(join(dir, 'settings.json'));
    // Act
    const written = await store.write({ cacheLimitBytes: Number.MAX_SAFE_INTEGER });
    // Assert
    expect(MAX_CACHE_LIMIT_BYTES).toBe(1024 ** 4);
    expect(written).toMatchObject({ ok: true, data: { cacheLimitBytes: MAX_CACHE_LIMIT_BYTES } });
    expect(store.snapshot().cacheLimitBytes).toBe(MAX_CACHE_LIMIT_BYTES);
    expect((await store.read()).cacheLimitBytes).toBe(MAX_CACHE_LIMIT_BYTES);
  });

  it('test_settings_cacheLimitBytes_above_one_TiB_in_a_hand_edited_file_is_clamped_on_load', () => {
    // Arrange
    const file = join(dir, 'settings.json');
    writeFileSync(file, JSON.stringify({ schemaVersion: 1, locale: 'vi', cacheLimitBytes: 2 ** 52, autosaveIntervalSec: 20, defaultQuality: 1 }));
    // Act
    const store = createSettingsStore(file);
    // Assert
    expect(store.snapshot().cacheLimitBytes).toBe(MAX_CACHE_LIMIT_BYTES);
  });

  it('test_settings_cacheLimitBytes_at_or_below_the_ceiling_is_kept', async () => {
    // Arrange + Act
    const store = createSettingsStore(join(dir, 'settings.json'));
    const exact = await store.write({ cacheLimitBytes: MAX_CACHE_LIMIT_BYTES });
    const small = await store.write({ cacheLimitBytes: 5_000_000 });
    // Assert
    expect(exact).toMatchObject({ ok: true, data: { cacheLimitBytes: MAX_CACHE_LIMIT_BYTES } });
    expect(small).toMatchObject({ ok: true, data: { cacheLimitBytes: 5_000_000 } });
  });
});
