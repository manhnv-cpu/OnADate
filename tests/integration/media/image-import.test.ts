// T-111 (FR-005 AC 1, AC 6) media:import of still pictures against the real vendored ffprobe and the generated image fixtures
// (scripts/fixtures/image-fixtures.mjs). Spike result (reports/fullstack-developer-261217-t111-image-decode-spike.md): EXIF branch A, HEIC off.
import { readFileSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TIMELINE_US } from '@shared/project/project-types';
import { MEDIA_EXTENSIONS, hasExtension } from '../../../src/main/dialog/allowed-extensions';
import { IMAGE_MAX_BYTES } from '../../../src/main/media/image-probe';
import { importMedia } from '../../../src/main/media/media-import-service';
import { FIXTURES, fixture, setupMediaHarness } from './media-harness';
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

const importOk = async (paths: string[]) => {
  const result = await importMedia({ paths, projectFps: 30 });
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
};

describe('imageImport', () => {
  it('test_imageImport_jpg_png_become_image_assets', async () => {
    // Arrange
    const paths = ['img-landscape-4000x3000.jpg', 'img-portrait-3000x4000.jpg', 'img-square-alpha.png'].map(fixture);
    // Act
    const data = await importOk(paths);
    // Assert: a picture never ends, has no sound and gets no proxy/sprite/waveform job
    expect(data.failed).toEqual([]);
    expect(data.assets.map((a) => [a.kind, a.probe.width, a.probe.height, a.probe.videoCodec])).toEqual([['image', 4000, 3000, 'mjpeg'], ['image', 3000, 4000, 'mjpeg'], ['image', 1000, 1000, 'png']]);
    for (const a of data.assets) expect(a.probe).toMatchObject({ durationUs: MAX_TIMELINE_US, hasAudio: false, isVfr: false, rotation: 0 });
    expect(data.jobs).toEqual([]);
    expect(spawned.filter((a) => a[0] === 'ffmpeg')).toEqual([]);
    for (const probe of spawned) expect(probe.join(' ')).toMatch(/-max_pixels 50000000 -pattern_type none -protocol_whitelist file,pipe -format_whitelist image2 -i \//);
  }, 30_000);

  it('test_imageImport_exif6_probe_is_3000x4000_rotation_90', async () => {
    // Arrange: stored 4000x3000 with EXIF Orientation 6
    // Act
    const data = await importOk([fixture('img-portrait-exif6-4000x3000.jpg')]);
    // Assert
    expect(data.assets[0]?.probe).toMatchObject({ width: 3000, height: 4000, rotation: 90 });
    expect(data.assets[0]?.probe.mirrored).toBeUndefined();
  }, 30_000);

  it('test_imageImport_pattern_named_file_reads_only_itself', async () => {
    // Arrange: `img-a%03d.jpg` (640x480) alone, then again next to an `img-a001.jpg` that is 3000x4000 (what image2's pattern would read)
    const alone = h.place('alone/img-a%03d.jpg', 'img-a%03d.jpg');
    const trap = h.place('trap/img-a%03d.jpg', 'img-a%03d.jpg');
    h.place('trap/img-a001.jpg', 'img-portrait-3000x4000.jpg');
    // Act
    const data = await importOk([alone, trap]);
    // Assert
    expect(data.failed).toEqual([]);
    expect(data.assets.map((a) => [a.originalPath, a.probe.width, a.probe.height])).toEqual([[alone, 640, 480], [trap, 640, 480]]);
  }, 30_000);

  it('test_imageImport_too_large_and_not_image_fail_with_codes', async () => {
    // Arrange: 54 MP, text named .jpg, a PNG named .jpg, a 64 MiB + 1 byte JPEG
    const huge = h.place('huge.jpg', 'img-landscape-4000x3000.jpg');
    truncateSync(huge, IMAGE_MAX_BYTES + 1);
    const pngAsJpg = h.place('really-a-png.jpg', readFileSync(join(FIXTURES, 'img-square-alpha.png')));
    const paths = [fixture('img-too-large-9000x6000.jpg'), fixture('not-image.jpg'), pngAsJpg, huge];
    // Act
    const data = await importOk(paths);
    // Assert: all refused before any process started (header and size checks), with fixed messages
    expect(data.assets).toEqual([]);
    expect(data.failed.map((f) => [f.error.code, f.error.details?.reason])).toEqual([
      ['MEDIA_UNSUPPORTED', 'image-too-large'],
      ['MEDIA_PROBE_FAILED', 'invalid-data'],
      ['MEDIA_UNSUPPORTED', 'image-codec-mismatch'],
      ['MEDIA_UNSUPPORTED', 'image-too-large'],
    ]);
    expect(spawned).toEqual([]);
    for (const f of data.failed) expect(JSON.stringify(f.error)).not.toMatch(/\/Users\/|\/private\//);
  }, 30_000);

  it('test_imageImport_undecodable_jpegs_are_invalid_data', async () => {
    // Arrange: audit S-02, a 16x16 SOF0 followed by a 16000x16000 SOF0 / by a JPEG-LS SOF55: the header check passes, the decoder fails
    const paths = ['img-double-sof-16x16.jpg', 'img-jpegls-sof55-16x16.jpg'].map(fixture);
    // Act
    const data = await importOk(paths);
    // Assert: ffprobe ran (rc 0, stream 16x16) but showed no frame, so neither file becomes an asset
    expect(data.assets).toEqual([]);
    expect(data.failed.map((f) => [f.error.code, f.error.details?.reason])).toEqual([['MEDIA_PROBE_FAILED', 'invalid-data'], ['MEDIA_PROBE_FAILED', 'invalid-data']]);
    expect(spawned.filter((a) => a[0] === 'ffprobe')).toHaveLength(2);
  }, 30_000);

  it('test_imageImport_heic_per_spike', async () => {
    // Arrange: spike (b) = HEIC off. The dialog/drop never grant it (not a media extension); a granted .heic is refused before any process
    const heic = h.place('IMG_4242.HEIC', Buffer.from('....ftypheic'));
    // Act
    const data = await importOk([heic]);
    // Assert
    expect(hasExtension(heic, MEDIA_EXTENSIONS)).toBe(false);
    expect(data.failed[0]?.error).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'heic-not-supported' } });
    expect(spawned).toEqual([]);
  });
});
