// T-111 (FR-005) image branch of the probe. JSON samples are cut from real `ffprobe -show_streams -show_frames -read_intervals %+#1` output of
// the vendored ffmpeg 9.0.2 (spike report fullstack-developer-261217-t111-image-decode-spike.md); no process runs except in the probeFile block.
import { mkdtempSync, realpathSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureFfmpegPaths } from '../../../../src/main/ffmpeg/ffmpeg-paths';
import { livePids } from '../../../../src/main/ffmpeg/spawn-ffmpeg';
import { IMAGE_MAX_BYTES, checkImageHeader } from '../../../../src/main/media/image-probe';
import { parseProbeJson, probeFile } from '../../../../src/main/media/probe';
import { MAX_TIMELINE_US } from '../../../../src/shared/project/project-types';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';

const MATRIX: Record<number, [string, number]> = {
  1: ['65536 0 0 / 0 65536 0', 0], 2: ['-65536 0 0 / 0 65536 0', -180], 3: ['-65536 0 0 / 0 -65536 0', -180], 4: ['65536 0 0 / 0 -65536 0', 0],
  5: ['0 65536 0 / 65536 0 0', -90], 6: ['0 65536 0 / -65536 0 0', -90], 7: ['0 -65536 0 / -65536 0 0', 90], 8: ['0 -65536 0 / 65536 0 0', 90],
};
/** ffprobe's `displaymatrix` text: three rows `0000000N: a b c`. */
const matrixText = (rows: string): string => `\n${[...rows.split(' / '), '0 0 1073741824'].map((r, i) => `0000000${i}: ${r.split(' ').map((v) => v.padStart(12)).join(' ')}`).join('\n')}\n`;
const image = (o: { codec?: string; width?: number; height?: number; exif?: number; audio?: boolean } = {}): unknown => ({
  frames: o.exif ? [{ media_type: 'video', width: o.width ?? 4000, height: o.height ?? 3000, side_data_list: [{ side_data_type: '3x3 displaymatrix', displaymatrix: matrixText(MATRIX[o.exif]?.[0] ?? ''), rotation: MATRIX[o.exif]?.[1] }, { side_data_type: 'EXIF metadata', size: 14 }] }] : [{ media_type: 'video', width: o.width ?? 4000, height: o.height ?? 3000 }],
  streams: [{ index: 0, codec_type: 'video', codec_name: o.codec ?? 'mjpeg', width: o.width ?? 4000, height: o.height ?? 3000, r_frame_rate: '25/1', avg_frame_rate: '25/1', duration: '0.040000' }, ...(o.audio ? [{ index: 1, codec_type: 'audio', codec_name: 'aac' }] : [])],
  format: { format_name: 'image2', duration: '0.040000' },
});

describe('probeImage (ffprobe JSON)', () => {
  it('test_probeImage_jpg_mjpeg_returns_image_with_size_and_60min_duration', () => {
    // Arrange + Act
    const r = parseProbeJson(image(), 'mjpeg');
    // Assert: image2 reports 0.04 s / 25 fps for one picture; neither is kept
    expect(r).toEqual({ ok: true, data: { kind: 'image', probe: { durationUs: MAX_TIMELINE_US, width: 4000, height: 3000, isVfr: false, rotation: 0, hasAudio: false, videoCodec: 'mjpeg' } } });
  });

  it('test_probeImage_exif6_swaps_displayed_size_and_sets_rotation', () => {
    // Arrange: branch A, ffmpeg turns the picture itself; the probe reads the first frame's display matrix
    // Act
    const r = parseProbeJson(image({ exif: 6 }), 'mjpeg');
    // Assert: stored 4000x3000, shown 3000x4000, turned 90 degrees clockwise
    expect(r.ok && r.data.probe).toMatchObject({ width: 3000, height: 4000, rotation: 90 });
    expect(r.ok && 'mirrored' in r.data.probe).toBe(false);
  });

  it('test_probeImage_all_8_exif_values_give_rotation_and_mirrored', () => {
    // Arrange
    const want: Record<number, [number, boolean, number]> = { 1: [0, false, 4000], 2: [180, true, 4000], 3: [180, false, 4000], 4: [0, true, 4000], 5: [90, true, 3000], 6: [90, false, 3000], 7: [270, true, 3000], 8: [270, false, 3000] };
    for (const exif of [1, 2, 3, 4, 5, 6, 7, 8]) {
      // Act
      const r = parseProbeJson(image({ exif }), 'mjpeg');
      // Assert
      const [rotation, mirrored, width] = want[exif] ?? [];
      expect(r.ok && [r.data.probe.rotation, r.data.probe.mirrored === true, r.data.probe.width], `EXIF ${exif}`).toEqual([rotation, mirrored, width]);
    }
  });

  it('test_probeImage_png_extension_with_webp_codec_is_MEDIA_UNSUPPORTED', () => {
    // Arrange + Act: the decoder must be the one the extension promises (tiff/webp/jpeg2000 decoders stay unreachable)
    const webp = parseProbeJson(image({ codec: 'webp' }), 'png');
    const jpegInPng = parseProbeJson(image({ codec: 'mjpeg' }), 'png');
    // Assert
    for (const r of [webp, jpegInPng]) expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-codec-mismatch' } } });
  });

  it('test_probeImage_over_50MP_is_image_too_large', () => {
    // Arrange + Act
    const over = parseProbeJson(image({ width: 9000, height: 6000 }), 'mjpeg');
    const at = parseProbeJson(image({ width: 10_000, height: 5_000 }), 'mjpeg');
    const zero = parseProbeJson(image({ width: 0, height: 0 }), 'mjpeg');
    // Assert: exactly 50 MP is accepted; a picture ffprobe could not size (max_pixels refusal) is unreadable
    expect(over).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-too-large' } } });
    expect(at.ok).toBe(true);
    expect(zero).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED', details: { reason: 'invalid-data' } } });
  });

  it('test_probeImage_no_decoded_frame_is_invalid_data', () => {
    // Arrange: audit S-02, a 16x16 JPEG with a second SOF (16000x16000) or a JPEG-LS SOF: ffprobe rc 0, stream 16x16, 0 frames
    const noFrame = { ...(image({ width: 16, height: 16 }) as Record<string, unknown>), frames: [] };
    const otherSize = { ...(image({ width: 16, height: 16 }) as Record<string, unknown>), frames: [{ media_type: 'video', width: 16000, height: 16000 }] };
    const noSizes = { ...(image({ width: 16, height: 16 }) as Record<string, unknown>), frames: [{ media_type: 'video' }] };
    // Act + Assert: the export would loop on a decode error until the stall watchdog, so import refuses the file
    for (const json of [noFrame, otherSize, noSizes]) expect(parseProbeJson(json, 'mjpeg')).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED', details: { reason: 'invalid-data' } } });
  });

  it('test_probeImage_has_no_audio', () => {
    // Arrange + Act: even a (forged) audio stream does not make an image audible
    const r = parseProbeJson(image({ audio: true }), 'mjpeg');
    // Assert
    expect(r.ok && r.data.probe).toMatchObject({ hasAudio: false });
    expect(r.ok && r.data.probe.audioCodec).toBeUndefined();
  });
});

const jpeg = (segments: number[][], sof?: [number, number]): Buffer => {
  const sofSeg = sof ? [0xff, 0xc0, 0, 17, 8, sof[1] >> 8, sof[1] & 255, sof[0] >> 8, sof[0] & 255, 3, ...new Array<number>(9).fill(0)] : [];
  return Buffer.from([0xff, 0xd8, ...segments.flat(), ...sofSeg, 0xff, 0xda, 0, 2]);
};
const app = (marker: number, payload: number): number[] => [0xff, marker, (payload + 2) >> 8, (payload + 2) & 255, ...new Array<number>(payload).fill(0x41)];
const png = (w: number, h: number): Buffer => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(b, 0);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};

describe('imageHeader (bytes read before any process starts)', () => {
  it('test_imageHeader_jpeg_sof_after_app_segments_and_png_ihdr_give_the_size', () => {
    // Arrange + Act
    const j = checkImageHeader(jpeg([app(0xe0, 14), app(0xe1, 3000), [0xff, 0xff], app(0xe2, 600)], [4000, 3000]), 'mjpeg');
    const p = checkImageHeader(png(1000, 1000), 'png');
    // Assert
    expect([j, p]).toEqual([{ ok: true, data: { width: 4000, height: 3000 } }, { ok: true, data: { width: 1000, height: 1000 } }]);
  });

  it('test_imageHeader_decompression_bomb_over_50MP_is_image_too_large', () => {
    // Arrange + Act: a few hundred bytes may declare 65535 x 65535 (4.3 GP); ffmpeg never gets to allocate it
    const j = checkImageHeader(jpeg([], [65_535, 65_535]), 'mjpeg');
    const p = checkImageHeader(png(30_000, 30_000), 'png');
    // Assert
    for (const r of [j, p]) expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-too-large' } } });
  });

  it('test_imageHeader_wrong_magic_truncated_or_sofless_fails_closed', () => {
    // Arrange
    const cases: [Buffer, 'mjpeg' | 'png', string, string][] = [
      [Buffer.from('BETO fixture: plain text'), 'mjpeg', 'MEDIA_PROBE_FAILED', 'invalid-data'],
      [png(10, 10), 'mjpeg', 'MEDIA_UNSUPPORTED', 'image-codec-mismatch'],
      [jpeg([], [10, 10]), 'png', 'MEDIA_UNSUPPORTED', 'image-codec-mismatch'],
      [jpeg([app(0xe1, 3000)]).subarray(0, 100), 'mjpeg', 'MEDIA_PROBE_FAILED', 'invalid-data'],
      [jpeg([[0xff, 0xe1, 0, 0]]), 'mjpeg', 'MEDIA_PROBE_FAILED', 'invalid-data'], // a length below 2 would never advance
      [jpeg([app(0xe0, 4)]), 'mjpeg', 'MEDIA_PROBE_FAILED', 'invalid-data'], // reaches SOS without a size
      [png(0, 10), 'png', 'MEDIA_PROBE_FAILED', 'invalid-data'],
    ];
    for (const [bytes, codec, code, reason] of cases) {
      // Act
      const r = checkImageHeader(bytes, codec);
      // Assert
      expect(r, `${code}/${reason}`).toMatchObject({ ok: false, error: { code, details: { reason } } });
    }
  });
});

describe('probeFile on pictures: refusals before spawn', () => {
  let bin: FakeBin;
  let dir: string;
  beforeEach(() => {
    bin = makeFakeBin({ ffprobe: ['--mode=hang-silent'] }); // a spawn would hang for 30 s: these tests must finish without one
    configureFfmpegPaths({ isPackaged: false, resourcesPath: '', appPath: '/nonexistent', env: { BETO_FFMPEG_DIR: bin.dir } });
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-probe-img-')));
  });
  afterEach(() => {
    bin.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  it('test_probeFile_heic_is_MEDIA_UNSUPPORTED_heic_not_supported_without_spawn', async () => {
    // Arrange: spike (b), this build cannot decode HEIC tile grids (no xstack)
    const file = join(dir, 'IMG_0001.HEIC');
    writeFileSync(file, 'x');
    // Act
    const r = await probeFile(file);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'heic-not-supported' } } });
    expect(livePids()).toEqual([]);
  });

  it('test_probeFile_image_over_64MiB_or_bomb_header_is_image_too_large_without_spawn', async () => {
    // Arrange
    const big = join(dir, 'big.jpg');
    writeFileSync(big, jpeg([], [100, 100]));
    truncateSync(big, IMAGE_MAX_BYTES + 1);
    const bomb = join(dir, 'bomb.png');
    writeFileSync(bomb, png(65_535, 65_535));
    // Act
    const results = [await probeFile(big), await probeFile(bomb)];
    // Assert
    for (const r of results) expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-too-large' } } });
    expect(IMAGE_MAX_BYTES).toBe(64 * 1024 * 1024);
    expect(livePids()).toEqual([]);
  });
});
