import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureFfmpegPaths } from '../../../../src/main/ffmpeg/ffmpeg-paths';
import { livePids } from '../../../../src/main/ffmpeg/spawn-ffmpeg';
import { parseProbeJson, probeFile } from '../../../../src/main/media/probe';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';

const stream = (o: Record<string, unknown>): Record<string, unknown> => ({ index: 0, ...o });
const video = (o: Record<string, unknown> = {}): Record<string, unknown> =>
  stream({ codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, r_frame_rate: '30/1', avg_frame_rate: '30/1', ...o });
const audio = (o: Record<string, unknown> = {}): Record<string, unknown> => stream({ codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2, ...o });
const doc = (streams: unknown[], duration: string | null = '10.000000'): unknown => ({ streams, format: duration === null ? {} : { duration } });

describe('probeParser', () => {
  it('test_probeParser_duration_over_24h_is_MEDIA_UNSUPPORTED_and_absurd_values_do_not_overflow', () => {
    // Arrange: audit S-03, the header of a tiny file can declare any duration; 24 h is the cap, exactly 24 h is still fine
    const day = 24 * 3600;
    // Act
    const exactly = parseProbeJson(doc([video(), audio()], String(day)));
    const over = parseProbeJson(doc([video(), audio()], String(day + 1)));
    const absurd = parseProbeJson(doc([video()], '1e305'));
    // Assert
    expect(exactly.ok && exactly.data.probe.durationUs).toBe(day * 1_000_000);
    expect(over).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'invalid-data' } } });
    expect(absurd).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED' } });
  });

  it('test_probeParser_r_ne_avg_frame_rate_sets_isVfr', () => {
    // Arrange: sample from coded-2160p30-hevc-vfr-60s.mp4
    const vfr = doc([video({ codec_name: 'hevc', width: 3840, height: 2160, r_frame_rate: '90000/1', avg_frame_rate: '5400000/179963' })], '59.987667');
    const cfr = doc([video(), audio()]);
    // Act
    const a = parseProbeJson(vfr);
    const b = parseProbeJson(cfr);
    // Assert
    expect(a.ok && a.data.probe).toMatchObject({ isVfr: true, fpsNum: 5_400_000, fpsDen: 179_963, durationUs: 59_987_667, videoCodec: 'hevc', hasAudio: false });
    expect(b.ok && b.data).toMatchObject({ kind: 'video', probe: { isVfr: false, fpsNum: 30, fpsDen: 1, hasAudio: true, audioCodec: 'aac', sampleRate: 48000, channels: 2, width: 1920, height: 1080, rotation: 0 } });
  });

  it('test_probeParser_displaymatrix_minus90_sets_rotation_90', () => {
    // Arrange
    const cases: [number, 0 | 90 | 180 | 270][] = [[-90, 90], [90, 270], [180, 180], [-180, 180], [0, 0], [-270, 270]];
    for (const [matrix, expected] of cases) {
      const r = parseProbeJson(doc([video({ side_data_list: [{ side_data_type: 'Display Matrix', rotation: matrix }] })]));
      // Act + Assert
      expect(r.ok && r.data.probe.rotation, `matrix ${matrix}`).toBe(expected);
    }
  });

  it('test_probeParser_no_streams_returns_MEDIA_UNSUPPORTED', () => {
    // Arrange + Act
    const none = parseProbeJson(doc([]));
    const dataOnly = parseProbeJson(doc([stream({ codec_type: 'data' })]));
    const coverArtOnly = parseProbeJson(doc([video({ disposition: { attached_pic: 1 } })]));
    // Assert
    for (const r of [none, dataOnly, coverArtOnly]) expect(!r.ok && r.error).toMatchObject({ code: 'MEDIA_UNSUPPORTED', retryable: false, details: { reason: 'invalid-data' } });
  });

  it('test_probeParser_audio_only_with_cover_art_is_audio_kind', () => {
    // Arrange + Act
    const r = parseProbeJson(doc([audio(), video({ disposition: { attached_pic: 1 } })], '30.0'));
    // Assert
    expect(r.ok && r.data).toMatchObject({ kind: 'audio', probe: { hasAudio: true, durationUs: 30_000_000, rotation: 0 } });
    expect(r.ok && r.data.probe.width).toBeUndefined();
  });

  it('test_probeParser_missing_duration_or_garbage_returns_MEDIA_PROBE_FAILED', () => {
    // Arrange + Act + Assert
    expect(parseProbeJson(doc([video()], null))).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED' } });
    expect(parseProbeJson(doc([video()], 'N/A'))).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED' } });
    expect(parseProbeJson('not an object')).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED' } });
    expect(parseProbeJson(null)).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED' } });
  });

  it('test_probeParser_zero_size_video_is_MEDIA_UNSUPPORTED', () => {
    // Arrange + Act
    const r = parseProbeJson(doc([video({ width: 0, height: 0 })]));
    // Assert
    expect(!r.ok && r.error.code).toBe('MEDIA_UNSUPPORTED');
  });
});

describe('probeFile', () => {
  let bin: FakeBin | undefined;
  afterEach(() => {
    vi.useRealTimers();
    bin?.cleanup();
    bin = undefined;
  });

  it('test_probeFile_hang_killed_after_30s_returns_MEDIA_PROBE_FAILED_timeout', async () => {
    // Arrange: S-04. BETO_FFMPEG_DIR points at a directory whose ffprobe hangs silently; fake clock
    bin = makeFakeBin({ ffprobe: ['--mode=hang-silent'] });
    configureFfmpegPaths({ isPackaged: false, resourcesPath: '', appPath: '/nonexistent', env: { BETO_FFMPEG_DIR: bin.dir } });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    // Act
    const pending = probeFile('/tmp/beto-does-not-matter.mp4');
    await vi.advanceTimersByTimeAsync(29_000);
    expect(livePids()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_500);
    const result = await pending;
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED', retryable: false, details: { reason: 'timeout' } } });
    expect(livePids()).toEqual([]);
  });

  it('test_probeFile_relative_or_dash_name_path_is_refused_without_spawn', async () => {
    // Arrange
    bin = makeFakeBin();
    configureFfmpegPaths({ isPackaged: false, resourcesPath: '', appPath: '/nonexistent', env: { BETO_FFMPEG_DIR: bin.dir } });
    // Act
    const result = await probeFile('-y');
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND' } });
    expect(livePids()).toEqual([]);
  });
});
