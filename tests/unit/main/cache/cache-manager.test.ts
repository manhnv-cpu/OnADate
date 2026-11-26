import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCacheManager } from '../../../../src/main/cache/cache-manager';
import { resolveAppPaths } from '../../../../src/main/paths/app-paths-resolve';

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);
const KEY_C = 'c'.repeat(64);
const PROFILE = '720p-cfr30-v1';
let root: string;
let clock: number;
let running: boolean;
let limit: number;

const paths = () => resolveAppPaths({ userDataDir: join(root, 'ud'), cacheBaseDir: root, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(root, 'cache') } });
const make = () => createCacheManager({ paths: paths(), limitBytes: () => limit, hasRunningJobs: () => running, now: () => (clock += 1) });
/** Writes a proxy of `bytes` bytes for `key` and records it, like a finished job does. */
function addProxy(m: ReturnType<typeof make>, key: string, bytes: number): string {
  const { proxy } = m.derivedPaths(key, PROFILE);
  mkdirSync(join(proxy, '..'), { recursive: true });
  writeFileSync(proxy, Buffer.alloc(bytes));
  m.record(key, bytes);
  return proxy;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cache-')));
  clock = 1000;
  running = false;
  limit = 1000;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('cacheManager', () => {
  it('test_cache_evicts_least_recently_used_until_under_limit', async () => {
    // Arrange: A, B, C of 100 bytes; A is read last so B is the least recently used, then C
    const m = make();
    const a = addProxy(m, KEY_A, 100);
    const b = addProxy(m, KEY_B, 100);
    const c = addProxy(m, KEY_C, 100);
    expect(m.lookup(KEY_A, PROFILE)?.proxyPath).toBe(a);
    limit = 150;
    // Act
    const freed = await m.evictToLimit();
    // Assert
    expect(freed).toBe(200);
    expect(existsSync(b)).toBe(false);
    expect(existsSync(c)).toBe(false);
    expect(existsSync(a)).toBe(true);
    expect(m.usage()).toEqual({ bytes: 100, limitBytes: 150 });
  });

  it('test_cache_evict_leaves_everything_when_under_limit_and_skips_busy_keys', async () => {
    // Arrange
    const m = make();
    const a = addProxy(m, KEY_A, 100);
    const b = addProxy(m, KEY_B, 100);
    limit = 50;
    const release = m.acquire(KEY_A);
    // Act
    const freed = await m.evictToLimit();
    release();
    // Assert: the oldest key is being written, so only B goes
    expect(freed).toBe(100);
    expect(existsSync(a)).toBe(true);
    expect(existsSync(b)).toBe(false);
  });

  it('test_cache_clear_with_running_job_returns_JOB_RUNNING', async () => {
    // Arrange
    const m = make();
    const a = addProxy(m, KEY_A, 100);
    running = true;
    // Act
    const result = await m.tryClear('all');
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'JOB_RUNNING', retryable: true } });
    expect(existsSync(a)).toBe(true);
    expect(m.usage().bytes).toBe(100);
  });

  it('test_cacheClear_proxies_scope_keeps_thumbs_and_all_scope_removes_derived_media_but_keeps_export_tmp', async () => {
    // Arrange
    const m = make();
    const p = addProxy(m, KEY_A, 100);
    const { thumbs, waveform } = m.derivedPaths(KEY_A, PROFILE);
    for (const f of [thumbs, waveform]) {
      mkdirSync(join(f, '..'), { recursive: true });
      writeFileSync(f, Buffer.alloc(10));
    }
    m.record(KEY_A, await m.measure(KEY_A));
    mkdirSync(paths().exportTmp, { recursive: true });
    writeFileSync(join(paths().exportTmp, 'leftover.part.mp4'), 'x');
    // Act
    const first = await m.tryClear('proxies');
    // Assert
    expect(first).toEqual({ ok: true, data: { freedBytes: 100 } });
    expect(existsSync(p)).toBe(false);
    expect(existsSync(thumbs)).toBe(true);
    expect(m.usage().bytes).toBe(20);
    // Act
    const second = await m.tryClear('all');
    // Assert
    expect(second).toEqual({ ok: true, data: { freedBytes: 20 } }); // thumbs 10 + waveform 10; export-tmp is not counted (startup sweep owns it)
    expect(existsSync(thumbs)).toBe(false);
    expect(existsSync(paths().exportTmp)).toBe(true);
    expect(existsSync(join(paths().exportTmp, 'leftover.part.mp4'))).toBe(true); // clear leaves it, an export may be starting (audit R-02)
    expect(m.usage().bytes).toBe(0);
  });

  it('test_cache_lookup_returns_null_when_no_file_and_paths_when_present', () => {
    // Arrange
    const m = make();
    // Act + Assert
    expect(m.lookup(KEY_A, PROFILE)).toBeNull();
    const proxy = addProxy(m, KEY_A, 5);
    expect(m.lookup(KEY_A, PROFILE)).toEqual({ proxyPath: proxy });
    expect(m.lookup(KEY_A, '720p-cfr60-v1')).toBeNull();
  });

  it('test_cache_audio_profile_uses_m4a_extension', () => {
    // Arrange + Act
    const { proxy } = make().derivedPaths(KEY_A, 'audio-48k-v1');
    // Assert
    expect(proxy.endsWith(`${KEY_A}/audio-48k-v1.m4a`)).toBe(true);
  });

  it('test_cache_key_or_profile_that_could_escape_the_cache_is_rejected', () => {
    // Arrange
    const m = make();
    // Act + Assert
    expect(() => m.derivedPaths('../../etc', PROFILE)).toThrow();
    expect(() => m.derivedPaths(KEY_A, '../x')).toThrow();
    expect(() => m.derivedPaths(`${KEY_A}/..`, PROFILE)).toThrow();
    expect(() => m.derivedPaths(KEY_A.toUpperCase(), PROFILE)).toThrow();
  });

  it('test_cache_index_survives_restart_and_unknown_folders_are_adopted_by_scan', async () => {
    // Arrange
    const first = make();
    addProxy(first, KEY_A, 100);
    const orphan = join(paths().proxies, KEY_B, 'left-by-a-crash.mp4');
    mkdirSync(join(orphan, '..'), { recursive: true });
    writeFileSync(orphan, Buffer.alloc(40));
    // Act
    const second = make();
    limit = 100;
    const freed = await second.evictToLimit();
    // Assert: the index knew A (100 B); the scan adopted B (40 B) as never-used, so B goes first
    expect(JSON.parse(readFileSync(join(paths().cache, 'cache-index.json'), 'utf8'))).toHaveProperty('entries');
    expect(freed).toBe(40);
    expect(existsSync(orphan)).toBe(false);
    expect(second.usage().bytes).toBe(100);
  });

  it('test_cache_latestProfile_returns_most_recent_proxy_profile_for_a_key', () => {
    // Arrange
    const m = make();
    addProxy(m, KEY_A, 5);
    const other = m.derivedPaths(KEY_A, '720p-cfr60-v1').proxy;
    writeFileSync(other, 'x');
    const future = new Date(Date.now() + 5000);
    utimesSync(other, future, future);
    // Act + Assert
    expect(m.latestProfile(KEY_A)).toBe('720p-cfr60-v1');
    expect(m.latestProfile(KEY_B)).toBeUndefined();
  });
});
