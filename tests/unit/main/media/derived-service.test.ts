// derived-service against the REAL cache manager and job runner, with the fake ffmpeg binary (no Electron, no media):
// failure paths, lock release, dedupe across project fps, getDerived fallbacks (review M5/M6, audit S-06).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureDerivedAsset, getDerivedFiles } from '../../../../src/main/media/derived-service';
import { KEY, createDerivedHarness, target } from './derived-service-harness';

const d = createDerivedHarness();
beforeEach(() => d.begin());
afterEach(() => d.end());

describe('derivedService failure paths', () => {
  it('test_derivedService_proxy_failure_queues_no_follow_ups_and_releases_the_cache_lock', async () => {
    // Arrange: every ffmpeg run fails; the cache already holds bytes for the key
    d.setup(['--mode=fail-exit']);
    const { proxy } = d.cache.derivedPaths(KEY, '720p-cfr30-v1');
    mkdirSync(join(proxy, '..'), { recursive: true });
    writeFileSync(join(proxy, '..', 'old.txt'), 'old');
    d.cache.record(KEY, 3);
    // Act
    const jobs = await ensureDerivedAsset(target());
    await d.idle();
    // Assert: one proxy job, no thumbnails or waveform job, and the key is evictable again (a held lock would make clear() skip it)
    expect(jobs.map((j) => j.kind)).toEqual(['proxy']);
    expect(d.spawned()).toHaveLength(1);
    expect(await d.cache.clear('all')).toBeGreaterThan(0);
  });

  it('test_derivedService_job_that_died_is_replaced_by_a_new_job_on_the_next_request', async () => {
    // Arrange: the first proxy job fails and settles
    d.setup(['--mode=fail-exit']);
    const [first] = await ensureDerivedAsset(target());
    await d.idle();
    // Act
    const [second] = await ensureDerivedAsset(target());
    await d.idle();
    // Assert: a settled job is not returned again (audit S-06; the pruning itself is pinned in derived-service-limits.test.ts)
    expect(first?.jobId).toBeDefined();
    expect(second?.jobId).toBeDefined();
    expect(second?.jobId).not.toBe(first?.jobId);
    expect(d.spawned()).toHaveLength(2);
  });

  it('test_derivedService_requests_for_30_and_60_fps_run_one_thumbnail_and_one_waveform_job', async () => {
    // Arrange: jobs take 300 ms and create their output file, so both proxies are in flight together
    d.setup(['--mode=ok', '--every=100', '--ms=300', '--writeLast=64']);
    // Act
    await ensureDerivedAsset(target({ fps: 30 }));
    await ensureDerivedAsset(target({ fps: 60 }));
    await d.idle();
    // Assert: thumbnails and waveform are per key (same files for every fps), so they run once; auditor note on derived-service.ts:80
    const lines = d.spawned();
    expect(lines.filter((l) => l.endsWith('.part.mp4'))).toHaveLength(2);
    expect(lines.filter((l) => l.endsWith('.part.png'))).toHaveLength(1);
    expect(lines.filter((l) => l.endsWith('waveform.pcm.tmp'))).toHaveLength(1);
  });

  it('test_derivedService_cache_entry_does_not_count_the_waveform_pcm_temp_file', async () => {
    // Arrange: every output is 4000 bytes, the pcm temp file is deleted after the peaks are written
    d.setup(['--mode=ok', '--writeLast=4000']);
    // Act
    await ensureDerivedAsset(target());
    await d.idle();
    // Assert: the recorded size equals what is on disk now (the temp file would add 4000)
    expect(existsSync(join(d.cache.derivedPaths(KEY, '720p-cfr30-v1').waveform, '..', 'waveform.pcm.tmp'))).toBe(false);
    expect(d.cache.usage().bytes).toBe(await d.cache.measure(KEY));
  });

  it('test_derivedService_not_enough_free_space_refuses_the_proxy_before_spawning', async () => {
    // Arrange: 1 MB free, a 10 s proxy may need up to 65 MB
    d.setup(['--mode=ok'], { freeBytes: () => Promise.resolve(1_000_000) });
    // Act + Assert
    await expect(ensureDerivedAsset(target())).rejects.toThrow(/disk/i);
    expect(d.spawned()).toEqual([]);
    expect(d.runner.list()).toEqual([]);
  });

  it('test_derivedService_queue_full_refuses_and_leaves_no_cache_lock_behind', async () => {
    // Arrange: no job may wait
    d.setup(['--mode=ok'], { maxQueued: 0 });
    mkdirSync(join(d.cache.derivedPaths(KEY, '720p-cfr30-v1').proxy, '..'), { recursive: true });
    writeFileSync(join(d.cache.derivedPaths(KEY, '720p-cfr30-v1').proxy, '..', 'old.txt'), 'old');
    d.cache.record(KEY, 3);
    // Act + Assert
    await expect(ensureDerivedAsset(target())).rejects.toThrow(/queue is full/);
    expect(await d.cache.clear('all')).toBeGreaterThan(0);
  });
});

describe('derivedService getDerived', () => {
  const proxyFile = (profile: string): string => {
    const p = d.cache.derivedPaths(KEY, profile).proxy;
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, 'proxy');
    return p;
  };

  it('test_derivedService_getDerived_does_not_hand_back_the_other_fps_proxy_while_the_requested_one_is_pending', async () => {
    // Arrange: a 60 fps proxy exists, the project now runs at 30 fps and its proxy job is still running
    d.setup(['--mode=hang-silent']);
    proxyFile('720p-cfr60-v1');
    await ensureDerivedAsset(target({ fps: 30 }));
    // Act
    const answer = await getDerivedFiles({ assetId: 'asset-1', fingerprintKey: KEY });
    // Assert: review M5, a visible miss instead of a plausible but wrong proxy (preview would drift against the timeline)
    expect(answer).toMatchObject({ ok: false, error: { code: 'CACHE_MISS' } });
  });

  it('test_derivedService_getDerived_for_an_asset_without_a_remembered_profile_uses_the_newest_proxy_on_disk', async () => {
    // Arrange: after an app restart nothing remembers which fps the asset was last requested at
    d.setup(['--mode=ok']);
    const p60 = proxyFile('720p-cfr60-v1');
    // Act
    const answer = await getDerivedFiles({ assetId: 'never-requested', fingerprintKey: KEY });
    // Assert
    expect(answer).toMatchObject({ ok: true, data: { proxyPath: p60 } });
  });
});
