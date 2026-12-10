// P14h step 2 (OQ-017, D11): the cache manager takes its limit from AppSettings.cacheLimitBytes, read live, so a change made in the
// Settings dialog (settings:set -> writeSettings) trims the real cache at once, with no restart. Wired the way media-ipc.ts wires it:
// limitBytes = getSettingsSnapshot().cacheLimitBytes, wireCacheLimit(onSettingsChanged). Real settings.json, real files, no mocks.
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wireCacheLimit } from '../../../../src/main/cache/cache-limit-wiring';
import { createCacheManager } from '../../../../src/main/cache/cache-manager';
import { resolveAppPaths } from '../../../../src/main/paths/app-paths-resolve';
import { configureSettings, getSettingsSnapshot, onSettingsChanged, writeSettings } from '../../../../src/main/settings/settings-store';

const KEYS = ['a', 'b', 'c'].map((c) => c.repeat(64));
const PROFILE = '720p-cfr30-v1';
let root: string;
let stopWiring: () => void;
beforeEach(() => void (root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-limit-settings-')))));
afterEach(() => {
  stopWiring?.();
  rmSync(root, { recursive: true, force: true });
});

/** Three 100-byte proxies, KEYS[0] the least recently used; the cache is wired to settings.json like in media-ipc.ts. */
async function setUp(limit: number) {
  configureSettings(join(root, 'ud'));
  mkdirSync(join(root, 'ud'), { recursive: true });
  await writeSettings({ cacheLimitBytes: limit });
  const paths = resolveAppPaths({ userDataDir: join(root, 'ud'), cacheBaseDir: root, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(root, 'cache') } });
  for (const d of [paths.proxies, paths.thumbs, paths.waveforms, paths.exportTmp]) mkdirSync(d, { recursive: true });
  let clock = 10;
  const cache = createCacheManager({ paths, limitBytes: () => getSettingsSnapshot().cacheLimitBytes, hasRunningJobs: () => false, now: () => (clock += 1) });
  const files = KEYS.map((key) => {
    const { proxy } = cache.derivedPaths(key, PROFILE);
    mkdirSync(join(proxy, '..'), { recursive: true });
    writeFileSync(proxy, Buffer.alloc(100));
    cache.record(key, 100);
    return proxy;
  });
  stopWiring = wireCacheLimit(cache, { onChanged: (listener) => onSettingsChanged(() => listener()) }, { warn: () => undefined });
  return { cache, files };
}

describe('cache limit from settings', () => {
  it('test_cache_evicts_to_settings_limit_after_change', async () => {
    // Arrange: 300 bytes cached, limit 1000, so the startup pass leaves everything
    const { cache, files } = await setUp(1000);
    await vi.waitFor(() => expect(cache.usage()).toEqual({ bytes: 300, limitBytes: 1000 }));
    // Act: the user lowers the limit to 150 bytes through the settings store (what settings:set does)
    const saved = await writeSettings({ cacheLimitBytes: 150 });
    // Assert: the oldest two keys went, the newest stays, and usage reports the new limit
    expect(saved.ok).toBe(true);
    await vi.waitFor(() => expect(existsSync(files[0] ?? '')).toBe(false));
    expect(existsSync(files[1] ?? '')).toBe(false);
    expect(existsSync(files[2] ?? '')).toBe(true);
    expect(cache.usage()).toEqual({ bytes: 100, limitBytes: 150 });
  });

  it('test_cache_raising_the_settings_limit_evicts_nothing', async () => {
    // Arrange: the cache is exactly at the limit (300 bytes)
    const { cache, files } = await setUp(300);
    await vi.waitFor(() => expect(cache.usage().limitBytes).toBe(300));
    // Act: the limit goes up, then a no-op write of the same value
    await writeSettings({ cacheLimitBytes: 5000 });
    await writeSettings({ cacheLimitBytes: 5000 });
    // Assert: every file is still there and usage reports the new limit
    await vi.waitFor(() => expect(cache.usage().limitBytes).toBe(5000));
    expect(files.map((f) => existsSync(f))).toEqual([true, true, true]);
  });

  it('test_cache_limit_zero_in_settings_evicts_everything_not_in_use', async () => {
    // Arrange
    const { files } = await setUp(1000);
    // Act: 0 is a valid limit (settings schema: integer >= 0)
    await writeSettings({ cacheLimitBytes: 0 });
    // Assert
    await vi.waitFor(() => expect(files.map((f) => existsSync(f))).toEqual([false, false, false]));
  });
});
