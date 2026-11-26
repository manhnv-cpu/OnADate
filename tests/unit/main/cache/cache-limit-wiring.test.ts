// D11: cacheLimitBytes is live. At startup the cache is swept of crash leftovers and trimmed to the limit, and every
// settings change trims it again (review M3).
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCacheManager } from '../../../../src/main/cache/cache-manager';
import { wireCacheLimit } from '../../../../src/main/cache/cache-limit-wiring';
import { resolveAppPaths } from '../../../../src/main/paths/app-paths-resolve';

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);

describe('cacheLimitWiring', () => {
  it('test_cacheLimitWiring_startup_sweeps_then_evicts_once_and_each_settings_change_evicts_again', async () => {
    // Arrange
    const order: string[] = [];
    const cache = { sweepStale: vi.fn(async () => (order.push('sweep'), 0)), evictToLimit: vi.fn(async () => (order.push('evict'), 0)) };
    let fire = (): void => undefined;
    const unsubscribe = vi.fn();
    const source = { onChanged: (l: () => void) => ((fire = l), unsubscribe) };
    // Act
    const stop = wireCacheLimit(cache, source, { warn: () => undefined });
    await vi.waitFor(() => expect(order).toEqual(['sweep', 'evict']));
    fire();
    await vi.waitFor(() => expect(cache.evictToLimit).toHaveBeenCalledTimes(2));
    stop();
    // Assert
    expect(cache.sweepStale).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('test_cacheLimitWiring_settings_listener_that_rejects_or_throws_never_becomes_an_unhandledRejection_and_logs_no_path', async () => {
    // Arrange: P03 re-audit, an async listener that rejects would reach the global handler (index.ts), which logs the reason with its paths
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const warn = vi.fn();
    let fire = (): void => undefined;
    const secret = Object.assign(new Error("ENOENT: no such file or directory, rm '/Users/u/Library/Caches/BETO/proxies/k'"), { code: 'ENOENT' });
    const cache = { sweepStale: () => Promise.resolve(0), evictToLimit: vi.fn().mockRejectedValueOnce(secret).mockRejectedValueOnce(secret).mockImplementation(() => { throw secret; }) };
    wireCacheLimit(cache, { onChanged: (l) => ((fire = l), () => undefined) }, { warn });
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1)); // the startup pass
    // Act: one change that rejects, one that throws synchronously
    expect(() => fire()).not.toThrow();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(2));
    expect(() => fire()).not.toThrow();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(3));
    await new Promise((r) => setTimeout(r, 50));
    process.off('unhandledRejection', unhandled);
    // Assert: only the errno code is logged, never the message or a path
    expect(unhandled).not.toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/\/Users|Library|no such file/);
    expect(warn.mock.calls[0]?.[1]).toEqual({ code: 'ENOENT' });
  });

  it('test_cacheLimitWiring_a_failing_eviction_is_logged_not_thrown', async () => {
    // Arrange
    const warn = vi.fn();
    const cache = { sweepStale: () => Promise.resolve(0), evictToLimit: () => Promise.reject(new Error('disk')) };
    // Act
    wireCacheLimit(cache, { onChanged: () => () => undefined }, { warn });
    // Assert
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
  });

  describe('with the real cache manager', () => {
    let root: string;
    let limit: number;
    beforeEach(() => {
      root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-limit-')));
      limit = 1_000_000;
    });
    afterEach(() => rmSync(root, { recursive: true, force: true }));

    it('test_cacheLimitWiring_lowering_the_limit_evicts_the_oldest_key_without_waiting_for_a_job', async () => {
      // Arrange: two keys of 100 bytes, A used before B; the limit is read live by the manager
      const paths = resolveAppPaths({ userDataDir: join(root, 'ud'), cacheBaseDir: root, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(root, 'cache') } });
      for (const d of [paths.proxies, paths.thumbs, paths.waveforms, paths.exportTmp]) mkdirSync(d, { recursive: true });
      let clock = 10;
      const cache = createCacheManager({ paths, limitBytes: () => limit, hasRunningJobs: () => false, now: () => (clock += 1) });
      const files = [KEY_A, KEY_B].map((key) => {
        const { proxy } = cache.derivedPaths(key, '720p-cfr30-v1');
        mkdirSync(join(proxy, '..'), { recursive: true });
        writeFileSync(proxy, Buffer.alloc(100));
        cache.record(key, 100);
        return proxy;
      });
      let fire = (): void => undefined;
      wireCacheLimit(cache, { onChanged: (l) => ((fire = l), () => undefined) }, { warn: () => undefined });
      await vi.waitFor(() => expect(existsSync(files[0] ?? '')).toBe(true)); // the startup pass found the cache under the limit
      // Act: the user lowers the limit to 150 bytes
      limit = 150;
      fire();
      // Assert
      await vi.waitFor(() => expect(existsSync(files[0] ?? '')).toBe(false));
      expect(existsSync(files[1] ?? '')).toBe(true);
    });
  });
});
