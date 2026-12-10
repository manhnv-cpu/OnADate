// Pure helpers of the golden harness: no ffmpeg, no filesystem (the real-ffmpeg half is tests/integration/golden).
import { describe, expect, it } from 'vitest';
import { evenSampleTimesUs, parseSsimAll } from '../../golden/golden-frames';
import { frameToUs, usToFrame } from '../../../src/shared/time';

describe('golden frames', () => {
  it('test_golden_parseSsimAll_reads_all_value_from_stderr', () => {
    // Arrange: the summary line ffmpeg's ssim filter prints (RGB inputs), with noise lines around it
    const stderr = ['ffmpeg version n7.1', '[Parsed_ssim_0 @ 0x1] SSIM R:0.950000 (13.0) G:0.960000 (14.0) B:0.940000 (12.2) All:0.951234 (13.1)', 'video:0kB audio:0kB'].join('\n');
    // Act
    const all = parseSsimAll(stderr);
    // Assert
    expect(all).toBe(0.951234);
  });

  it('test_golden_parseSsimAll_without_all_line_throws', () => {
    // Arrange: ffmpeg failed before the filter printed its summary
    const stderr = 'Error opening input file a.png.\nError opening input files: No such file or directory';
    // Act + Assert
    expect(() => parseSsimAll(stderr)).toThrow(/All:/);
  });

  it('test_golden_evenSampleTimesUs_20_frame_starts_skip_first_and_last', () => {
    // Arrange: 12 s at 30 fps = frames 0..359
    // Act
    const times = evenSampleTimesUs(12_000_000, 20, 30);
    // Assert: 20 increasing frame starts, never frame 0 or frame 359
    const frames = times.map((t) => usToFrame(t, 30));
    expect(times).toHaveLength(20);
    expect(times).toEqual(frames.map((k) => frameToUs(k, 30)));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(times).size).toBe(20);
    expect(frames[0]).toBeGreaterThanOrEqual(1);
    expect(frames[19]).toBeLessThanOrEqual(358);
  });

  it('test_golden_evenSampleTimesUs_12s_30fps_20_samples_are_evenly_spread_from_frame_1_to_358', () => {
    // Arrange: 360 frames, interior 1..358, 19 gaps of 357/19 = 18.79 frames
    const expectedFrames = [1, 20, 39, 57, 76, 95, 114, 133, 151, 170, 189, 208, 226, 245, 264, 283, 302, 320, 339, 358];
    // Act
    const times = evenSampleTimesUs(12_000_000, 20, 30);
    // Assert: exact list, first and last at the edges of the interior, gaps differ by at most one frame
    const frames = times.map((t) => usToFrame(t, 30));
    expect(frames).toEqual(expectedFrames);
    const gaps = frames.slice(1).map((k, i) => k - (frames[i] ?? 0));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
  });

  it('test_golden_evenSampleTimesUs_one_sample_is_the_middle_interior_frame', () => {
    // Arrange + Act: interior 1..358 -> middle 179
    const times = evenSampleTimesUs(12_000_000, 1, 30);
    // Assert
    expect(times).toEqual([frameToUs(179, 30)]);
  });

  it('test_golden_evenSampleTimesUs_count_equal_to_interior_frames_returns_each_once', () => {
    // Arrange: 1 s at 30 fps = frames 0..29, interior 1..28
    // Act
    const frames = evenSampleTimesUs(1_000_000, 28, 30).map((t) => usToFrame(t, 30));
    // Assert
    expect(frames).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
  });

  it('test_golden_evenSampleTimesUs_more_samples_than_interior_frames_throws', () => {
    // Arrange: 1 s at 30 fps has 28 interior frames
    // Act + Assert
    expect(() => evenSampleTimesUs(1_000_000, 29, 30)).toThrow(RangeError);
  });
});
