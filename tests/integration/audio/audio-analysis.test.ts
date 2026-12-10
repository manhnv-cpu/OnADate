// The measuring helpers of the audio tests: PCM decoded by the real ffmpeg, RMS computed in JS (PROJECT_STATUS.md: no astats/metadata).
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePcmS16Stereo, meanVolumeDb, parseMeanVolume, rmsDbfs, streamDurationsS } from './audio-analysis';

const FIXTURES = resolve(__dirname, '../../fixtures/media/generated');

/** `seconds` of a 1 kHz sine at `amplitude` (0..1 of full scale), 48 kHz, left and right the same. */
function sine(seconds: number, amplitude: number): Int16Array {
  const pcm = new Int16Array(seconds * 48_000 * 2);
  for (let i = 0; i < pcm.length / 2; i++) {
    const v = Math.round(amplitude * 32767 * Math.sin((2 * Math.PI * 1000 * i) / 48_000));
    pcm[2 * i] = v;
    pcm[2 * i + 1] = v;
  }
  return pcm;
}

describe('audio analysis helpers', () => {
  it('test_audioAnalysis_rmsDbfs_full_scale_sine_returns_minus_3_01', () => {
    // Arrange
    const pcm = sine(1, 1);
    // Act
    const db = rmsDbfs(pcm, 0, 1);
    // Assert
    expect(Math.abs(db - -3.01)).toBeLessThanOrEqual(0.01);
  });

  it('test_audioAnalysis_rmsDbfs_reads_the_left_channel_of_the_window_only', () => {
    // Arrange: left is silent in the first second and a full-scale sine in the second; right is always loud
    const loud = sine(1, 1);
    const pcm = new Int16Array(loud.length * 2);
    pcm.set(loud, loud.length);
    for (let i = 0; i < pcm.length / 2; i++) pcm[2 * i + 1] = 20000;
    // Act
    const first = rmsDbfs(pcm, 0, 1);
    const second = rmsDbfs(pcm, 1, 2);
    // Assert
    expect(first).toBe(Number.NEGATIVE_INFINITY);
    expect(Math.abs(second - -3.01)).toBeLessThanOrEqual(0.01);
  });

  it('test_audioAnalysis_rmsDbfs_empty_or_out_of_range_window_throws', () => {
    // Arrange
    const pcm = sine(1, 0.5);
    // Act + Assert
    expect(() => rmsDbfs(pcm, 0.5, 0.5)).toThrow(RangeError);
    expect(() => rmsDbfs(pcm, 0.5, 1.5)).toThrow(RangeError);
  });

  it('test_audioAnalysis_parseMeanVolume_reads_volumedetect_line', () => {
    // Arrange
    const stderr = [
      '[Parsed_volumedetect_0 @ 0x600001f3c000] n_samples: 960000',
      '[Parsed_volumedetect_0 @ 0x600001f3c000] mean_volume: -23.0 dB',
      '[Parsed_volumedetect_0 @ 0x600001f3c000] max_volume: -20.0 dB',
    ].join('\n');
    // Act + Assert
    expect(parseMeanVolume(stderr)).toBe(-23);
    expect(() => parseMeanVolume('no such line')).toThrow(/mean_volume/);
  });

  it('test_audioAnalysis_decode_sine_fixture_rms_minus_26_pm_0_5', () => {
    // Arrange: the fixture is mono at -20 dBFS peak (-23 dBFS RMS); decoding to stereo spreads it over L/R at -3 dB (swresample)
    // Act
    const pcm = decodePcmS16Stereo(resolve(FIXTURES, 'sine-1khz-10s.wav'));
    // Assert: 10 s at 48 kHz, interleaved
    expect(pcm.length).toBe(10 * 48_000 * 2);
    expect(Math.abs(rmsDbfs(pcm, 4, 4.1) - -26.02)).toBeLessThanOrEqual(0.5);
  });

  it('test_audioAnalysis_meanVolumeDb_sine_fixture_reads_the_volumedetect_mean', () => {
    // Arrange + Act
    const mean = meanVolumeDb(resolve(FIXTURES, 'sine-1khz-10s.wav'));
    // Assert: the mono file itself, -20 dBFS peak sine = about -23 dB mean
    expect(Math.abs(mean - -23)).toBeLessThanOrEqual(0.5);
  });

  it('test_audioAnalysis_streamDurationsS_reads_both_streams_and_refuses_a_missing_one', () => {
    // Arrange + Act
    const both = streamDurationsS(resolve(FIXTURES, 'beepflash-1080p30-30s.mp4'));
    // Assert
    expect(both.video).toBeGreaterThan(29.9);
    expect(both.video).toBeLessThan(30.1);
    expect(Math.abs(both.audio - 30)).toBeLessThan(0.1);
    expect(() => streamDurationsS(resolve(FIXTURES, 'silent-video-1080p30-5s.mp4'))).toThrow(/audio/);
  });
});
