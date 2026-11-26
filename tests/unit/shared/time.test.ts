import { describe, expect, it } from 'vitest';
import { frameToUs, msToUs, snapToFrameUs, usToFfmpegTime, usToFrame } from '@shared/time';

describe('time', () => {
  it('test_time_frameToUs_30fps_frame1_returns_33333', () => {
    // Arrange + Act
    const us = frameToUs(1, 30);
    // Assert
    expect(us).toBe(33333);
  });

  it('test_time_frameToUs_60fps_frame1_returns_16667', () => {
    expect(frameToUs(1, 60)).toBe(16667);
  });

  it('test_time_usToFrame_roundtrip_0_to_108000_frames_exact', () => {
    // Arrange: 108000 frames = 60 minutes at 30 fps (the project limit, BR-005)
    const mismatches: number[] = [];
    // Act
    for (let n = 0; n <= 108000; n++) {
      if (usToFrame(frameToUs(n, 30), 30) !== n) mismatches.push(n);
    }
    // Assert
    expect(mismatches).toEqual([]);
  });

  it('test_time_usToFrame_roundtrip_0_to_216000_frames_60fps_exact', () => {
    const mismatches: number[] = [];
    for (let n = 0; n <= 216000; n++) {
      if (usToFrame(frameToUs(n, 60), 60) !== n) mismatches.push(n);
    }
    expect(mismatches).toEqual([]);
  });

  it('test_time_snapToFrameUs_between_frames_returns_nearest_frame_boundary', () => {
    // 50000 us at 30 fps = frame 1.5 -> rounds to frame 2 = 66667 us
    expect(snapToFrameUs(50000, 30)).toBe(66667);
    expect(snapToFrameUs(49999, 30)).toBe(33333);
  });

  it('test_time_usToFfmpegTime_formats_6_decimals', () => {
    expect(usToFfmpegTime(12_345_678)).toBe('12.345678');
    expect(usToFfmpegTime(0)).toBe('0.000000');
    expect(usToFfmpegTime(1)).toBe('0.000001');
    expect(usToFfmpegTime(3_600_000_000)).toBe('3600.000000');
  });

  it('test_time_usToFfmpegTime_negative_keeps_sign', () => {
    expect(usToFfmpegTime(-1_500_000)).toBe('-1.500000');
  });

  it('test_time_msToUs_converts_and_rounds_to_integer', () => {
    expect(msToUs(1500)).toBe(1_500_000);
    expect(msToUs(0.0004)).toBe(0);
    expect(Number.isInteger(msToUs(33.3333))).toBe(true);
  });

  it('test_time_non_finite_input_throws_instead_of_producing_garbage', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(() => usToFfmpegTime(bad)).toThrow(RangeError);
      expect(() => usToFrame(bad, 30)).toThrow(RangeError);
      expect(() => frameToUs(bad, 30)).toThrow(RangeError);
      expect(() => snapToFrameUs(bad, 30)).toThrow(RangeError);
      expect(() => msToUs(bad)).toThrow(RangeError);
    }
  });

  it('test_time_negative_zero_is_normalised_to_positive_zero', () => {
    expect(Object.is(usToFrame(-1000, 30), 0)).toBe(true);
    expect(Object.is(frameToUs(-1e-9, 30), 0)).toBe(true);
    expect(Object.is(msToUs(-0.0001), 0)).toBe(true);
    expect(usToFfmpegTime(-0.4)).toBe('0.000000');
  });
});
