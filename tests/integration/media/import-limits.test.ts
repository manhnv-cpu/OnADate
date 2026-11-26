// Resource limits against real ffmpeg (audit S-03, S-06): output size cap, queue cap, free-space check.
import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { MediaAsset } from '@shared/project/project-types';
import { fingerprintKey } from '@shared/project/fingerprint-key';
import { ensureDerivedAssets } from '../../../src/main/media/derived-service';
import { computeFingerprint } from '../../../src/main/media/fingerprint';
import { importMedia } from '../../../src/main/media/media-import-service';
import { proxyArgs } from '../../../src/main/media/derived-jobs';
import { probeFile } from '../../../src/main/media/probe';
import { fixture, setupMediaHarness } from './media-harness';
import type { MediaHarness } from './media-harness';

let h: MediaHarness;
afterEach(() => h.cleanup());

describe('derived job limits', () => {
  it('test_proxy_fs_cap_stops_real_ffmpeg_and_the_truncated_output_is_discarded', async () => {
    // Arrange: audit S-03. A cap of 200 kB on a clip whose proxy needs more; ffmpeg exits 0 after truncating (measured)
    h = setupMediaHarness();
    const clip = fixture('coded-1080p30-h264-10s.mp4');
    const probed = await probeFile(clip);
    if (!probed.ok) throw new Error(probed.error.code);
    const part = `${h.dir}/capped.part.mp4`;
    const out = `${h.dir}/capped.mp4`;
    const capBytes = 200_000;
    // Act
    const jobId = h.runner.enqueue({
      kind: 'proxy', bin: 'ffmpeg', durationUs: probed.data.probe.durationUs, partPath: part, outputPath: out, outputCap: { path: part, bytes: capBytes },
      args: proxyArgs({ inputPath: clip, outputPath: part, kind: 'video', probe: probed.data.probe, fps: 30, capBytes }),
    });
    await h.idle();
    // Assert
    const failed = h.events.find((e) => e.name === 'job:failed' && (e.payload as { jobId: string }).jobId === jobId);
    expect(failed?.payload).toMatchObject({ error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'invalid-data' } } });
    expect(existsSync(out)).toBe(false);
    expect(existsSync(part)).toBe(false);
  }, 60_000);

  it('test_ensureDerived_queue_full_returns_JOB_RUNNING_to_the_renderer', async () => {
    // Arrange: no job may wait
    h = setupMediaHarness(20 * 1024 ** 3, { maxQueued: 0 });
    const imported = await importMedia({ paths: [fixture('silent-video-1080p30-5s.mp4')], projectFps: 30 });
    if (!imported.ok) throw new Error(imported.error.code);
    // Act: the import itself succeeds (the asset is fine), the later ensureDerived reports the refusal
    const again = await ensureDerivedAssets({ assets: imported.data.assets, projectFps: 30 });
    // Assert
    expect(imported.data.assets).toHaveLength(1);
    expect(imported.data.jobs).toEqual([]);
    expect(again).toMatchObject({ ok: false, error: { code: 'JOB_RUNNING' } });
  }, 30_000);

  it('test_ensureDerived_not_enough_free_space_returns_DISK_FULL_and_spawns_nothing', async () => {
    // Arrange: 1 kB free
    h = setupMediaHarness(20 * 1024 ** 3, { freeBytes: () => Promise.resolve(1024) });
    const imported = await importMedia({ paths: [fixture('silent-video-1080p30-5s.mp4')], projectFps: 30 });
    if (!imported.ok) throw new Error(imported.error.code);
    // Act
    const again = await ensureDerivedAssets({ assets: imported.data.assets, projectFps: 30 });
    // Assert
    expect(again).toMatchObject({ ok: false, error: { code: 'DISK_FULL' } });
    expect(h.runner.list()).toEqual([]);
    expect(imported.data.jobs).toEqual([]);
  }, 30_000);

  // Free space as a script: the n-th answer decides whether the n-th proxy may start (after the import, which is made with no room at all)
  const roomScript = (answers: boolean[]): { freeBytes: (dir: string) => Promise<number>; arm: () => void } => {
    let armed = false;
    let calls = 0;
    return {
      freeBytes: () => Promise.resolve(armed ? (answers[calls++] ? 20 * 1024 ** 3 : 1024) : 1024),
      arm: () => void (armed = true),
    };
  };
  const importUnprocessed = async (names: string[]): Promise<MediaAsset[]> => {
    const imported = await importMedia({ paths: names.map(fixture), projectFps: 30 });
    if (!imported.ok) throw new Error(imported.error.code);
    expect(imported.data.jobs).toEqual([]); // no room at import time: the assets exist, nothing was queued
    return imported.data.assets;
  };

  it('test_ensureDerived_disk_full_for_a_later_asset_keeps_the_refs_of_the_jobs_already_queued', async () => {
    // Arrange: room for the first proxy only
    const room = roomScript([true, false]);
    h = setupMediaHarness(20 * 1024 ** 3, { freeBytes: room.freeBytes });
    const assets = await importUnprocessed(['silent-video-1080p30-5s.mp4', 'audio-only-30s.m4a']);
    room.arm();
    // Act
    const result = await ensureDerivedAssets({ assets, projectFps: 30 });
    // Assert: the queued job is reported (the renderer needs its id to follow it), the refused asset has none
    expect(result.ok && result.data.jobs.map((j) => [j.assetId, j.kind])).toEqual([[assets[0]?.id, 'proxy']]);
    await h.idle();
  }, 60_000);

  it('test_ensureDerived_disk_full_for_one_asset_still_processes_the_assets_after_it', async () => {
    // Arrange: no room for the first proxy, room for the second
    const room = roomScript([false, true]);
    h = setupMediaHarness(20 * 1024 ** 3, { freeBytes: room.freeBytes });
    const assets = await importUnprocessed(['silent-video-1080p30-5s.mp4', 'audio-only-30s.m4a']);
    room.arm();
    // Act
    const result = await ensureDerivedAssets({ assets, projectFps: 30 });
    await h.idle();
    // Assert
    expect(result.ok && result.data.jobs.map((j) => [j.assetId, j.kind])).toEqual([[assets[1]?.id, 'proxy']]);
  }, 60_000);

  it('test_ensureDerived_cache_file_as_source_is_skipped_and_spawns_nothing', async () => {
    // Arrange: a finished proxy sits in the cache; a compromised renderer offers it as the source of a new asset (derived folders are readable)
    h = setupMediaHarness();
    const imported = await importMedia({ paths: [fixture('silent-video-1080p30-5s.mp4')], projectFps: 30 });
    if (!imported.ok) throw new Error(imported.error.code);
    await h.idle();
    const real = imported.data.assets[0] as MediaAsset;
    const proxyPath = h.cache.derivedPaths(await fingerprintKey(real.fingerprint), '720p-cfr30-v1').proxy;
    // the renderer sends the proxy's OWN fingerprint, so only the cache-file rule (not the fingerprint check) can refuse it
    const disguised: MediaAsset = { ...real, id: '00000000-0000-4000-8000-0000000000b1', originalPath: proxyPath, fingerprint: await computeFingerprint(proxyPath, real.probe.durationUs) };
    const before = h.events.length;
    // Act
    const result = await ensureDerivedAssets({ assets: [disguised], projectFps: 60 });
    // Assert
    expect(result).toEqual({ ok: true, data: { jobs: [] } });
    expect(h.runner.list()).toEqual([]);
    expect(h.events.slice(before).filter((e) => e.name === 'job:progress')).toEqual([]);
  }, 60_000);
});
