// media:import / media:ensureDerived / media:getDerived against the real ffmpeg build and the generated fixtures
// (npm run ffmpeg:build + npm run fixtures:gen must have run). AC-008, AC-009, AC-010 (cache part), AC-037 (proxy part), S-05.
import { statSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fingerprintKey } from '@shared/project/fingerprint-key';
import { THUMB_CELL_HEIGHT, THUMB_CELL_WIDTH, thumbnailGrid } from '@shared/thumbnail-sprite';
import type { MediaAsset } from '@shared/project/project-types';
import { ensureDerivedAssets, getDerivedFiles } from '../../../src/main/media/derived-service';
import { importMedia } from '../../../src/main/media/media-import-service';
import { spawnCount } from '../../../src/main/ffmpeg/spawn-ffmpeg';
import { beepTimesSeconds, flashTimesSeconds } from './av-sync-measure';
import { fixture, ffprobeJson, setupMediaHarness } from './media-harness';
import type { MediaHarness } from './media-harness';

const spawned: string[][] = [];
vi.mock('../../../src/main/ffmpeg/spawn-ffmpeg', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../src/main/ffmpeg/spawn-ffmpeg')>();
  return { ...real, spawnFfmpeg: (bin: 'ffmpeg' | 'ffprobe', binPath: string, args: string[]) => (spawned.push([bin, ...args]), real.spawnFfmpeg(bin, binPath, args)) };
});

let h: MediaHarness;
beforeAll(() => void (h = setupMediaHarness()));
afterAll(() => h.cleanup());
beforeEach(() => void (spawned.length = 0));

const run = async (paths: string[], projectFps: 30 | 60 = 30, idleMs?: number) => {
  const r = await importMedia({ paths, projectFps });
  if (!r.ok) throw new Error(`import failed: ${r.error.code}`);
  await h.idle(idleMs);
  return r.data;
};
const derivedOf = async (asset: MediaAsset) => {
  const r = await getDerivedFiles({ assetId: asset.id, fingerprintKey: await fingerprintKey(asset.fingerprint) });
  return r.ok ? r.data : null;
};

describe('mediaImport derived files', () => {
  it('test_mediaImport_4k_hevc_vfr_proxy_is_cfr_at_project_fps', async () => {
    // Arrange + Act: AC-008, 4K HEVC VFR clip into a 30 fps project
    const started = Date.now();
    const result = await importMedia({ paths: [fixture('coded-2160p30-hevc-vfr-60s.mp4')], projectFps: 30 });
    const toBin = Date.now() - started;
    if (!result.ok) throw new Error(result.error.code);
    await h.idle();
    const asset = result.data.assets[0];
    const derived = asset ? await derivedOf(asset) : null;
    // Assert: the asset is in the bin quickly, VFR is detected, jobs were started
    expect(toBin).toBeLessThan(2000);
    expect(asset?.probe).toMatchObject({ width: 3840, height: 2160, isVfr: true, videoCodec: 'hevc', hasAudio: false });
    expect(result.data.jobs.map((j) => j.kind)).toEqual(['proxy']);
    // Assert: real ffmpeg reported progress (the runner asked for `-progress pipe:1`), ending at the full duration
    const progress = h.events.filter((e) => e.name === 'job:progress').map((e) => e.payload as { kind: string; ratio: number });
    expect(progress.filter((p) => p.kind === 'proxy').length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...progress.filter((p) => p.kind === 'proxy').map((p) => p.ratio))).toBeGreaterThan(0.9);
    // Assert: proxy is h264 720p, constant 30/1
    const proxy = ffprobeJson(derived?.proxyPath ?? '/missing', 'stream=codec_name,r_frame_rate,avg_frame_rate,width,height').streams[0];
    expect(proxy).toMatchObject({ codec_name: 'h264', r_frame_rate: '30/1', avg_frame_rate: '30/1', width: 1280, height: 720 });
    // Assert: sprite = fixed 160x90 cells in the shared grid (60 s -> 50 columns x 2 rows), no waveform for a silent clip
    const grid = thumbnailGrid(asset?.probe.durationUs ?? 0);
    const sprite = ffprobeJson(derived?.thumbsSpritePath ?? '/missing', 'stream=width,height').streams[0];
    expect(grid).toEqual({ count: 60, columns: 50, rows: 2 });
    expect(sprite).toMatchObject({ width: grid.columns * THUMB_CELL_WIDTH, height: grid.rows * THUMB_CELL_HEIGHT });
    expect(derived).toMatchObject({ thumbIntervalUs: 1_000_000 });
    expect(derived?.waveformPath).toBeUndefined();
    expect(h.cache.usage().bytes).toBeGreaterThan(0);
  }, 120_000);

  it('test_mediaImport_audio_only_makes_aac_48k_proxy_and_100_peaks_per_second_no_thumbnails', async () => {
    // Arrange + Act
    const data = await run([fixture('audio-only-30s.m4a')]);
    const asset = data.assets[0];
    const derived = asset ? await derivedOf(asset) : null;
    // Assert
    expect(asset).toMatchObject({ kind: 'audio', probe: { hasAudio: true } });
    expect(data.jobs.map((j) => j.kind)).toEqual(['proxy']);
    expect(ffprobeJson(derived?.proxyPath ?? '/missing', 'stream=codec_name,sample_rate').streams[0]).toMatchObject({ codec_name: 'aac', sample_rate: '48000' });
    expect(derived?.proxyPath?.endsWith('audio-48k-v1.m4a')).toBe(true);
    expect(derived?.thumbsSpritePath).toBeUndefined();
    expect(derived?.samplesPerPeak).toBe(80);
    expect(Math.abs(statSync(derived?.waveformPath ?? '/missing').size - 3000)).toBeLessThanOrEqual(2);
    expect(h.events.filter((e) => e.name === 'job:done').map((e) => (e.payload as { kind: string }).kind).sort()).toContain('waveform');
  }, 60_000);

  it('test_mediaImport_silent_video_gets_proxy_and_thumbnails_but_no_waveform', async () => {
    // Arrange + Act
    const data = await run([fixture('silent-video-1080p30-5s.mp4')]);
    const derived = data.assets[0] ? await derivedOf(data.assets[0]) : null;
    // Assert
    expect(derived?.proxyPath).toBeDefined();
    expect(derived?.thumbsSpritePath).toBeDefined();
    expect(derived?.waveformPath).toBeUndefined();
  }, 60_000);

  it('test_derived_second_request_hits_cache_no_spawn', async () => {
    // Arrange: everything for the clip is in the cache
    const data = await run([fixture('coded-1080p30-h264-10s.mp4')]);
    const asset = data.assets[0] as MediaAsset;
    const spawnsBefore = spawnCount();
    spawned.length = 0;
    // Act: AC-010 cache part: asking again (also with a stale-but-equal copy of the asset) spawns nothing
    const again = await ensureDerivedAssets({ assets: [asset], projectFps: 30 });
    // Assert
    expect(again).toEqual({ ok: true, data: { jobs: [] } });
    expect(spawnCount()).toBe(spawnsBefore);
    expect(spawned).toEqual([]);
    expect((await derivedOf(asset))?.proxyPath).toBeDefined();
  }, 60_000);

  it('test_derived_concurrent_requests_share_one_job', async () => {
    // Arrange
    const imported = await importMedia({ paths: [fixture('coded-1080p60-h264-10s.mp4')], projectFps: 60 });
    if (!imported.ok) throw new Error(imported.error.code);
    const asset = imported.data.assets[0] as MediaAsset;
    // Act: the proxy is still running when the same asset is requested again
    const second = await ensureDerivedAssets({ assets: [asset], projectFps: 60 });
    const third = await ensureDerivedAssets({ assets: [asset], projectFps: 60 });
    await h.idle();
    // Assert
    expect(imported.data.jobs).toHaveLength(1);
    expect(second.ok && second.data.jobs).toEqual(imported.data.jobs);
    expect(third.ok && third.data.jobs).toEqual(imported.data.jobs);
    expect(spawned.filter((a) => a[0] === 'ffmpeg' && a.includes('h264_videotoolbox'))).toHaveLength(1);
  }, 60_000);

  it('test_ensureDerived_asset_with_ungranted_path_or_changed_fingerprint_is_skipped_without_spawn', async () => {
    // Arrange: a compromised renderer asks for derived files of a path nobody granted, and of a file whose bytes changed
    const clip = fixture('coded-1080p30-h264-10s.mp4');
    const imported = await importMedia({ paths: [clip], projectFps: 30 });
    if (!imported.ok) throw new Error(imported.error.code);
    await h.idle();
    const real = imported.data.assets[0] as MediaAsset;
    const ungranted: MediaAsset = { ...real, id: '00000000-0000-4000-8000-0000000000a1', originalPath: '/etc/hosts' };
    const changed: MediaAsset = { ...real, id: '00000000-0000-4000-8000-0000000000a2', fingerprint: { ...real.fingerprint, headTailSha256: 'f'.repeat(64) } };
    spawned.length = 0;
    // Act
    const result = await ensureDerivedAssets({ assets: [ungranted, changed], projectFps: 30 });
    // Assert
    expect(result).toEqual({ ok: true, data: { jobs: [] } });
    expect(spawned).toEqual([]);
  }, 60_000);

  it('test_proxy_vfr_5min_av_offset_le_1_frame', async () => {
    // Arrange + Act: AC-037 proxy part. VFR 5 min clip, flash + beep every 10 s starting at t=0
    // Budget 300 s: parallel test files share one h264_videotoolbox hardware encoder, proxy took ~125 s under the full suite vs ~26 s alone (debugger-261209-proxy-vfr-flake-under-load.md)
    const data = await run([fixture('beepflash-1080p30-vfr-5min.mp4')], 30, 300_000);
    const proxy = (data.assets[0] ? await derivedOf(data.assets[0]) : null)?.proxyPath ?? '/missing';
    const flashes = flashTimesSeconds(proxy, 30);
    const beeps = beepTimesSeconds(proxy);
    // Assert: 30 events, every beep within one frame of its flash, first and last alike (no drift)
    expect(flashes).toHaveLength(30);
    expect(beeps).toHaveLength(30);
    const offsets = beeps.map((b, i) => Math.abs(b - (flashes[i] ?? Number.NaN)));
    expect(Math.max(...offsets)).toBeLessThanOrEqual(1 / 30);
    expect(ffprobeJson(proxy, 'stream=r_frame_rate,avg_frame_rate').streams[0]).toMatchObject({ r_frame_rate: '30/1', avg_frame_rate: '30/1' });
  }, 330_000);
});
