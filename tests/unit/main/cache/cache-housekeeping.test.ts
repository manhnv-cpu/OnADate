// Startup sweep of crash leftovers, free-space check, index write errors, derived-dir matcher (review Lows, audit S-03).
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveCacheIndex } from '../../../../src/main/cache/cache-index';
import { createCacheManager } from '../../../../src/main/cache/cache-manager';
import { createDerivedDirsMatcher } from '../../../../src/main/cache/derived-dirs';
import { resolveAppPaths } from '../../../../src/main/paths/app-paths-resolve';

const KEY = 'c'.repeat(64);
let root: string;
let running: boolean;
const paths = () => resolveAppPaths({ userDataDir: join(root, 'ud'), cacheBaseDir: root, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(root, 'cache') } });
const touch = (p: string, bytes = 10): string => (mkdirSync(join(p, '..'), { recursive: true }), writeFileSync(p, Buffer.alloc(bytes)), p);

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-house-')));
  running = false;
  for (const d of [paths().proxies, paths().thumbs, paths().waveforms, paths().exportTmp]) mkdirSync(d, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('cacheManager housekeeping', () => {
  it('test_cache_sweepStale_deletes_part_and_pcm_temp_files_but_keeps_real_outputs', async () => {
    // Arrange: what a crash leaves behind next to finished files
    const m = createCacheManager({ paths: paths(), limitBytes: () => 1e9, hasRunningJobs: () => running });
    const p = paths();
    const stale = [touch(join(p.proxies, KEY, '720p-cfr30-v1.part.mp4')), touch(join(p.thumbs, KEY, 'sprite-v2-160x90-1s.part.png')), touch(join(p.waveforms, KEY, 'waveform.pcm.tmp')), touch(join(p.waveforms, KEY, 'peaks-100ps-v1.bin.part'))];
    const keep = [touch(join(p.proxies, KEY, '720p-cfr30-v1.mp4')), touch(join(p.thumbs, KEY, 'sprite-v2-160x90-1s.png')), touch(join(p.waveforms, KEY, 'peaks-100ps-v1.bin'))];
    // Act
    const freed = await m.sweepStale();
    // Assert
    expect(freed).toBe(40);
    expect(stale.map(existsSync)).toEqual([false, false, false, false]);
    expect(keep.map(existsSync)).toEqual([true, true, true]);
  });

  it('test_cache_sweepStale_does_nothing_while_a_job_runs_because_it_would_delete_live_outputs', async () => {
    // Arrange
    const m = createCacheManager({ paths: paths(), limitBytes: () => 1e9, hasRunningJobs: () => running });
    const live = touch(join(paths().proxies, KEY, '720p-cfr30-v1.part.mp4'));
    running = true;
    // Act + Assert
    expect(await m.sweepStale()).toBe(0);
    expect(existsSync(live)).toBe(true);
  });

  it('test_cache_sweepStale_skips_a_key_a_job_has_just_acquired', async () => {
    // Arrange: re-review Low, a job queued after the sweep began must not lose its .part file (the rename would then fail)
    const m = createCacheManager({ paths: paths(), limitBytes: () => 1e9, hasRunningJobs: () => running });
    const p = paths();
    const busyPart = touch(join(p.proxies, KEY, '720p-cfr30-v1.part.mp4'));
    const idlePart = touch(join(p.proxies, 'e'.repeat(64), '720p-cfr30-v1.part.mp4'));
    const release = m.acquire(KEY);
    // Act
    await m.sweepStale();
    // Assert
    expect(existsSync(busyPart)).toBe(true);
    expect(existsSync(idlePart)).toBe(false);
    // Act: the job ends, the next sweep may take its leftovers
    release();
    await m.sweepStale();
    expect(existsSync(busyPart)).toBe(false);
  });

  it.each([
    ['plenty of room', 10_000_000, true],
    ['less than needed', 999, false],
  ])('test_cache_hasRoomFor_%s', async (_name, free, expected) => {
    // Arrange: free space is injected, no real disk is asked
    const m = createCacheManager({ paths: paths(), limitBytes: () => 1e9, hasRunningJobs: () => false, freeBytes: () => Promise.resolve(free) });
    // Act + Assert
    expect(await m.hasRoomFor(1000)).toBe(expected);
  });

  it('test_cache_index_write_failure_is_reported_once_through_the_logger_not_swallowed', () => {
    // Arrange: the cache dir is a file, so the index cannot be created
    const blocked = join(root, 'blocked');
    writeFileSync(blocked, 'x');
    const onError = vi.fn();
    // Act
    saveCacheIndex(blocked, join(blocked, 'cache-index.json'), [], onError);
    // Assert
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('test_cache_derived_dirs_matcher_accepts_files_inside_even_through_a_symlinked_dir_and_nothing_else', () => {
    // Arrange: the configured dir is reached through a symlink; callers pass canonical paths
    const real = join(root, 'real-cache');
    mkdirSync(real);
    const link = join(root, 'link-cache');
    symlinkSync(real, link);
    const inside = createDerivedDirsMatcher([link]);
    // Act + Assert
    expect(inside(join(real, 'k', 'p.mp4'))).toBe(true);
    expect(inside(join(root, 'real-cache-evil', 'p.mp4'))).toBe(false);
    expect(inside(join(root, 'media', 'clip.mp4'))).toBe(false);
  });
});
