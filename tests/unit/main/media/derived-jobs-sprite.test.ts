// Thumbnail sprite (fixed grid, review M7/D10), waveform PCM and the output size caps (audit S-03) of the derived jobs.
import { describe, expect, it } from 'vitest';
import { THUMB_CELL_HEIGHT, THUMB_CELL_WIDTH, THUMB_MAX_COLUMNS, THUMB_MAX_COUNT, thumbnailGrid } from '@shared/thumbnail-sprite';
import type { MediaProbe } from '@shared/project/project-types';
import { validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { assertTypedFilterGraph } from '../../../../src/main/ffmpeg/typed-filter-graph';
import { DERIVED_FILTERS, PEAKS_PER_SECOND, SAMPLES_PER_PEAK, WAVEFORM_RATE_HZ, proxyArgs, thumbnailArgs, waveformArgs, waveformPcmCap, proxyOutputCap } from '../../../../src/main/media/derived-jobs';
import { createPeakAccumulator } from '../../../../src/main/media/waveform-peaks';

const probe = (o: Partial<MediaProbe> = {}): MediaProbe => ({ durationUs: 60_000_000, width: 3840, height: 2160, fpsNum: 30, fpsDen: 1, isVfr: true, rotation: 0, videoCodec: 'hevc', hasAudio: true, sampleRate: 48000, channels: 2, ...o });
const valueAfter = (args: string[], flag: string): string | undefined => args[args.indexOf(flag) + 1];
const IN = '/cache/in.mp4';
const OUT = '/cache/out.part.mp4';

describe('derivedJobs thumbnails and waveform', () => {
  it('test_thumbnailArgs_one_per_second_fixed_160x90_cells_in_a_grid_not_a_single_row', () => {
    // Arrange + Act: 59.99 s -> 60 cells, one row of 50 would be too wide for the GPU long before 60 min, so 50 columns
    const args = thumbnailArgs({ inputPath: IN, outputPath: '/cache/s.part.png', durationUs: 59_987_667 });
    // Assert
    expect(valueAfter(args, '-vf')).toBe('fps=fps=1,scale=w=160:h=90:force_original_aspect_ratio=increase,crop=w=160:h=90,tile=layout=50x2');
    expect(valueAfter(args, '-frames:v')).toBe('1');
    expect(args).toEqual(expect.arrayContaining(['-an', '-f', 'image2']));
    expect(validateFfmpegArgs(args)).toEqual({ ok: true });
    expect(() => assertTypedFilterGraph(valueAfter(args, '-vf') ?? '', DERIVED_FILTERS)).not.toThrow();
  });

  it('test_thumbnailGrid_shared_layout_is_bounded_so_the_image_fits_a_gpu_texture_at_the_cap', () => {
    // Arrange + Act
    const short = thumbnailGrid(1);
    const five = thumbnailGrid(5_000_000);
    const cap = thumbnailGrid(9_000_000_000);
    // Assert: columns shrink for short clips, rows grow with duration, never past 3600 cells and 16384 px
    expect(short).toEqual({ count: 1, columns: 1, rows: 1 });
    expect(five).toEqual({ count: 5, columns: 5, rows: 1 });
    expect(cap).toEqual({ count: THUMB_MAX_COUNT, columns: THUMB_MAX_COLUMNS, rows: 72 });
    expect(cap.columns * THUMB_CELL_WIDTH).toBeLessThanOrEqual(16384);
    expect(cap.rows * THUMB_CELL_HEIGHT).toBeLessThanOrEqual(16384);
    expect(valueAfter(thumbnailArgs({ inputPath: IN, outputPath: OUT, durationUs: 9_000_000_000 }), '-vf')).toContain('tile=layout=50x72');
  });

  it('test_waveformArgs_decodes_mono_8k_pcm_s16le_to_temp_file', () => {
    // Arrange + Act
    const args = waveformArgs({ inputPath: IN, pcmPath: '/cache/w.pcm', durationUs: 10_000_000 });
    // Assert
    expect(args).toEqual(expect.arrayContaining(['-vn', '-ac', '1', '-ar', String(WAVEFORM_RATE_HZ), '-f', 's16le']));
    expect(args.at(-1)).toBe('/cache/w.pcm');
    expect(validateFfmpegArgs(args)).toEqual({ ok: true });
  });

  it('test_waveformPeaks_100_per_second', () => {
    // Arrange: 2.5 s at 8 kHz: 1 s loud (half scale), 1 s silent, 0.5 s one full-scale spike in the middle
    expect(PEAKS_PER_SECOND * SAMPLES_PER_PEAK).toBe(WAVEFORM_RATE_HZ);
    const samples = new Int16Array(2.5 * WAVEFORM_RATE_HZ);
    samples.fill(-16384, 0, WAVEFORM_RATE_HZ);
    samples[2 * WAVEFORM_RATE_HZ + 1000] = 32767;
    const acc = createPeakAccumulator();
    // Act: feed in odd-sized chunks, a chunk boundary must not move a peak
    const bytes = Buffer.from(samples.buffer);
    for (let at = 0; at < bytes.length; at += 777) acc.push(bytes.subarray(at, at + 777));
    const peaks = acc.finish();
    // Assert
    expect(peaks.length).toBe(250);
    expect(peaks[0]).toBe(128);
    expect(peaks[99]).toBe(128);
    expect(peaks[100]).toBe(0);
    expect(peaks[200 + Math.floor(1000 / SAMPLES_PER_PEAK)]).toBe(255);
    expect(peaks[249]).toBe(0);
  });

  it('test_waveformPeaks_partial_last_window_counts_as_one_peak', () => {
    // Arrange
    const acc = createPeakAccumulator();
    // Act
    acc.push(Buffer.from(new Int16Array(SAMPLES_PER_PEAK + 5).fill(100).buffer));
    // Assert
    expect(acc.finish().length).toBe(2);
  });
});

describe('derivedJobs output size caps (S-03)', () => {
  it('test_proxyArgs_include_fs_cap_scaled_to_duration_and_placed_before_the_output', () => {
    // Arrange + Act
    const minute = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe({ durationUs: 60_000_000 }), fps: 30, arch: 'arm64' });
    const day = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe({ durationUs: 86_400_000_000 }), fps: 30, arch: 'arm64' });
    // Assert: dur_s x 1.5 MB + 50 MB, never above 20 GiB
    expect(valueAfter(minute, '-fs')).toBe(String(60 * 1_500_000 + 50_000_000));
    expect(minute.indexOf('-fs')).toBeLessThan(minute.length - 1);
    expect(minute.at(-1)).toBe(OUT);
    expect(proxyOutputCap(60_000_000)).toBe(140_000_000);
    expect(valueAfter(day, '-fs')).toBe(String(20 * 1024 ** 3));
    expect(validateFfmpegArgs(minute)).toEqual({ ok: true });
  });

  it('test_waveformArgs_include_fs_cap_scaled_to_the_pcm_size_of_the_declared_duration', () => {
    // Arrange + Act: mono 8 kHz s16le is 16000 bytes per second
    const args = waveformArgs({ inputPath: IN, pcmPath: '/cache/w.pcm', durationUs: 3600 * 1_000_000 });
    // Assert
    expect(waveformPcmCap(3600 * 1_000_000)).toBe(Math.ceil(3600 * WAVEFORM_RATE_HZ * 2 * 1.5) + 1_000_000);
    expect(valueAfter(args, '-fs')).toBe(String(waveformPcmCap(3600 * 1_000_000)));
    expect(args.at(-1)).toBe('/cache/w.pcm');
  });
});
