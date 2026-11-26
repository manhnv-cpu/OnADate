// Failure and refusal paths of media:import / media:ensureDerived against real ffmpeg: AC-009, S-05 (ffconcat, HLS), file named -y,
// cache files are no sources (review Low), FIFO in a granted folder (audit S-05).
import { execFileSync } from 'node:child_process';
import { closeSync, constants, openSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAsset } from '@shared/project/project-types';
import { allowRead } from '../../../src/main/security/path-guard';
import { ensureDerivedAssets } from '../../../src/main/media/derived-service';
import { importMedia } from '../../../src/main/media/media-import-service';
import { fixture, setupMediaHarness } from './media-harness';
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

describe('mediaImport failures', () => {
  it('test_mediaImport_corrupt_and_not_media_fail_individually_others_succeed', async () => {
    // Arrange: AC-009
    const paths = [fixture('corrupt-truncated.mp4'), fixture('coded-1080p30-h264-10s.mp4'), fixture('not-media.mp4'), '/tmp/beto-never-granted/ghost.mp4'];
    // Act
    const result = await importMedia({ paths, projectFps: 30 });
    await h.idle();
    // Assert
    if (!result.ok) throw new Error(result.error.code);
    expect(result.data.assets).toHaveLength(1);
    expect(result.data.assets[0]?.originalPath.endsWith('coded-1080p30-h264-10s.mp4')).toBe(true);
    expect(result.data.failed.map((f) => f.path)).toEqual([paths[0], paths[2], paths[3]]);
    expect(result.data.failed.map((f) => f.error.code)).toEqual(['MEDIA_PROBE_FAILED', 'MEDIA_PROBE_FAILED', 'MEDIA_NOT_FOUND']);
    for (const f of result.data.failed) {
      expect(f.error.retryable).toBe(false);
      expect(JSON.stringify(f.error)).not.toMatch(/moov|Invalid data|\/Users\//);
    }
  }, 60_000);

  it('test_mediaImport_ungranted_path_is_refused_without_spawn', async () => {
    // Arrange: the file exists but no dialog/drop granted it
    // Act
    const result = await importMedia({ paths: ['/etc/hosts'], projectFps: 30 });
    // Assert
    expect(result).toMatchObject({ ok: true, data: { assets: [], failed: [{ path: '/etc/hosts', error: { code: 'MEDIA_NOT_FOUND' } }] } });
    expect(spawned).toEqual([]);
  });

  it('test_mediaImport_ffconcat_script_named_mp4_is_rejected', async () => {
    // Arrange: S-05. holiday.mp4 is an ffconcat script pointing at a real clip in a subfolder
    h.place('private/secret.mp4', 'coded-1080p30-h264-10s.mp4');
    const holiday = h.place('holiday.mp4', Buffer.from('ffconcat version 1.0\nfile private/secret.mp4\n'));
    // Act
    const result = await importMedia({ paths: [holiday], projectFps: 30 });
    // Assert
    if (!result.ok) throw new Error(result.error.code);
    expect(result.data.assets).toEqual([]);
    expect(result.data.failed[0]?.error).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'format-not-whitelisted' } });
    const probe = spawned.find((a) => a[0] === 'ffprobe') ?? [];
    expect(probe.join(' ')).toContain('-format_whitelist mov,mp3,aac,wav');
    expect(probe.join(' ')).toContain('-protocol_whitelist file,pipe');
    expect(h.events.filter((e) => e.name === 'job:done' || e.name === 'job:failed')).not.toContainEqual(expect.objectContaining({ payload: expect.objectContaining({ result: { outputPath: expect.stringContaining('secret') } }) }));
  });

  it('test_mediaImport_hls_playlist_named_mp4_is_rejected', async () => {
    // Arrange: an HLS playlist (no HLS demuxer in this build; the whitelist would refuse it as well)
    const playlist = h.place('stream.mp4', Buffer.from('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\nhttp://127.0.0.1:9/seg0.ts\n#EXT-X-ENDLIST\n'));
    // Act
    const result = await importMedia({ paths: [playlist], projectFps: 30 });
    // Assert
    if (!result.ok) throw new Error(result.error.code);
    expect(result.data.assets).toEqual([]);
    expect(['MEDIA_UNSUPPORTED', 'MEDIA_PROBE_FAILED']).toContain(result.data.failed[0]?.error.code);
  });

  it('test_mediaImport_file_named_dash_y_imports_as_a_path_not_as_an_option', async () => {
    // Arrange: a file literally called "-y" (an option name) next to the clip
    const odd = h.place('-y', 'sine-1khz-10s.wav');
    // Act
    const result = await importMedia({ paths: [odd], projectFps: 30 });
    await h.idle();
    // Assert
    if (!result.ok) throw new Error(result.error.code);
    expect(result.data.failed).toEqual([]);
    expect(result.data.assets[0]).toMatchObject({ kind: 'audio', originalPath: odd });
    expect(spawned.find((a) => a[0] === 'ffprobe')).toContain(odd);
  }, 60_000);
});

describe('mediaImport refusals', () => {
  it('test_mediaImport_a_file_inside_the_cache_folder_is_refused_as_a_source', async () => {
    // Arrange: review Low, a renderer could import a proxy that LRU may delete later
    const clip = h.place('real.mp4', 'coded-1080p30-h264-10s.mp4');
    const first = await importMedia({ paths: [clip], projectFps: 30 });
    await h.idle();
    if (!first.ok) throw new Error(first.error.code);
    const proxy = h.cache.lookup(await keyOf(first.data.assets[0]), '720p-cfr30-v1')?.proxyPath ?? '/missing';
    spawned.length = 0;
    // Act
    const result = await importMedia({ paths: [proxy], projectFps: 30 });
    // Assert
    expect(result).toMatchObject({ ok: true, data: { assets: [], failed: [{ error: { code: 'MEDIA_NOT_FOUND' } }] } });
    expect(spawned).toEqual([]);
  }, 60_000);

  it('test_ensureDerived_fifo_in_granted_folder_is_skipped_without_blocking', async () => {
    // Arrange: audit S-05, a FIFO named pipe.mp4 in a folder the user granted; opening it blocks a libuv thread
    const clip = h.place('fifo-source.mp4', 'coded-1080p30-h264-10s.mp4');
    const imported = await importMedia({ paths: [clip], projectFps: 30 });
    await h.idle();
    if (!imported.ok) throw new Error(imported.error.code);
    const fifo = `${h.dir}/media/pipe.mp4`;
    execFileSync('mkfifo', [fifo]);
    allowRead(fifo);
    const asset: MediaAsset = { ...(imported.data.assets[0] as MediaAsset), id: '00000000-0000-4000-8000-0000000000f1', originalPath: fifo };
    spawned.length = 0;
    // Act: 5 requests (more than the libuv pool of 4) must all come back
    const answers = await Promise.race([
      Promise.all(Array.from({ length: 5 }, () => ensureDerivedAssets({ assets: [asset], projectFps: 30 }))),
      new Promise<'blocked'>((r) => setTimeout(() => r('blocked'), 3000)),
    ]);
    closeSync(openSync(fifo, constants.O_RDWR)); // releases any blocked reader so the test cannot leak threads
    // Assert
    expect(answers).not.toBe('blocked');
    expect(spawned).toEqual([]);
    expect(readFileSync('/etc/hosts').length).toBeGreaterThan(0); // main-process fs still answers
  }, 30_000);
});

const keyOf = async (asset: MediaAsset | undefined): Promise<string> => (await import('@shared/project/fingerprint-key')).fingerprintKey((asset as MediaAsset).fingerprint);
