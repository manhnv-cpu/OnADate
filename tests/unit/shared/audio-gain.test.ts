// The one gain/fade formula the export graph and the preview share (FR-020, FR-022).
import { describe, expect, it } from 'vitest';
import { GAIN_DB_MAX, GAIN_DB_MIN, clampGainDb, clipLinearGain, dbToLinear, fadeEnvelope } from '@shared/audio-gain';
import { makeClip, makeTrack } from '../../support/project-builder';

const S = 1_000_000;

describe('audio gain formula', () => {
  it('test_audioGain_dbToLinear_minus6_returns_0_501187', () => {
    // Arrange + Act
    const linear = dbToLinear(-6);
    // Assert
    expect(Math.abs(linear - 0.501187)).toBeLessThanOrEqual(1e-6);
  });

  it('test_audioGain_clampGainDb_minus80_and_plus20_return_minus60_and_12', () => {
    // Arrange + Act
    const clamped = [clampGainDb(-80), clampGainDb(20), clampGainDb(-3.5)];
    // Assert
    expect(clamped).toEqual([GAIN_DB_MIN, GAIN_DB_MAX, -3.5]);
    expect([GAIN_DB_MIN, GAIN_DB_MAX]).toEqual([-60, 12]);
  });

  it('test_audioGain_clampGainDb_nan_throws_range_error', () => {
    // Arrange + Act + Assert
    expect(() => clampGainDb(Number.NaN)).toThrow(RangeError);
  });

  it('test_audioGain_fadeEnvelope_midpoint_of_fadein_returns_0_5', () => {
    // Arrange: 1 s fade in on a 10 s clip; half a second in
    // Act
    const e = fadeEnvelope(1 * S, 0, 10 * S, 0.5 * S);
    // Assert
    expect(e).toBeCloseTo(0.5, 9);
  });

  it('test_audioGain_fadeEnvelope_between_fades_returns_1', () => {
    // Arrange + Act
    const e = fadeEnvelope(1 * S, 1 * S, 10 * S, 5 * S);
    // Assert
    expect(e).toBe(1);
  });

  it('test_audioGain_fadeEnvelope_at_durUs_returns_0', () => {
    // Arrange + Act
    const e = fadeEnvelope(1 * S, 1 * S, 10 * S, 10 * S);
    // Assert
    expect(e).toBe(0);
  });

  it('test_audioGain_fadeEnvelope_no_fades_returns_1_everywhere_even_at_the_edges', () => {
    // Arrange + Act
    const edges = [0, 10 * S].map((at) => fadeEnvelope(0, 0, 10 * S, at));
    // Assert
    expect(edges).toEqual([1, 1]);
  });

  it('test_audioGain_fadeEnvelope_offset_outside_clip_is_clamped_to_0_1', () => {
    // Arrange + Act
    const out = [fadeEnvelope(1 * S, 1 * S, 10 * S, -5), fadeEnvelope(1 * S, 1 * S, 10 * S, 11 * S)];
    // Assert
    expect(out).toEqual([0, 0]);
  });

  it('test_audioGain_clipLinearGain_clip_minus6_track_plus6_returns_1', () => {
    // Arrange
    const track = makeTrack('audio', { gainDb: 6 });
    const clip = makeClip({ trackId: track.id, assetId: 'a', gainDb: -6 });
    // Act
    const g = clipLinearGain(clip, track, 5 * S, 10 * S);
    // Assert
    expect(Math.abs(g - 1)).toBeLessThanOrEqual(1e-12);
  });

  it('test_audioGain_clipLinearGain_multiplies_gain_by_the_fade_envelope', () => {
    // Arrange: 0 dB, 1 s fade in; half way in
    const track = makeTrack('audio');
    const clip = makeClip({ trackId: track.id, assetId: 'a', fadeInUs: 1 * S });
    // Act
    const g = clipLinearGain(clip, track, 0.5 * S, 10 * S);
    // Assert
    expect(g).toBeCloseTo(0.5, 9);
  });
});
