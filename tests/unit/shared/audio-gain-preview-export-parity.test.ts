// Preview and export must give a clip the same gain at every moment (FR-020, FR-022, review M3). Two code paths build it:
// the preview calls clipLinearGain (min of the two fade ramps), the export writes `volume` + one `afade` per fade, which FFmpeg
// multiplies. No FFmpeg here: the filters from audioGainFilters are parsed and evaluated the way FFmpeg defines them
// (afade curve=tri is a straight line from 0 to 1 over [st, st+d]; type=out is 1 minus that line; chained filters multiply).
// Real samples are measured by tests/integration/audio/audio-export.test.ts; this file pins the formulas against each other.
import { describe, expect, it } from 'vitest';
import { clipLinearGain } from '@shared/audio-gain';
import { audioGainFilters } from '@shared/export-compiler/stages/audio-gain-stage';
import { makeClip, makeTrack } from '../../support/project-builder';

const S = 1_000_000;
// volume is written with 6 decimals (rounding error <= 5e-7) and the fade factor is <= 1, so 1e-6 is the honest floor.
// Time needs no allowance: every input is an integer of microseconds and `st`/`d` are written to the microsecond.
const TOLERANCE = 1e-6;

/** Gain factor one emitted filter applies `t` seconds into the clip. Throws on any filter this model does not know. */
function factorAt(filter: string, t: number): number {
  const volume = /^volume=volume=(\d+\.\d{6})$/.exec(filter);
  if (volume) return Number(volume[1]);
  const fade = /^afade=t=(in|out):st=(\d+\.\d{6}):d=(\d+\.\d{6}):curve=tri$/.exec(filter);
  if (!fade) throw new Error(`filter not modelled: ${filter}`);
  const [, type, st, d] = fade;
  if (Number(d) <= 0) throw new Error(`afade with no length: ${filter}`);
  const ramp = Math.min(1, Math.max(0, (t - Number(st)) / Number(d)));
  return type === 'in' ? ramp : 1 - ramp;
}

const exportGain = (filters: string[], offsetUs: number): number => filters.reduce((g, f) => g * factorAt(f, offsetUs / S), 1);

/** Moments worth checking: both ends, the middle, and for each fade its edges, quarter and half points, one microsecond each side. */
function sampleOffsets(fadeInUs: number, fadeOutUs: number, durUs: number): number[] {
  const raw = [0, 1, Math.floor(durUs / 2), durUs - 1, durUs];
  for (const f of [fadeInUs, fadeOutUs].filter((x) => x > 0)) {
    for (const p of [f / 4, f / 2, f - 1, f, f + 1, durUs - f - 1, durUs - f, durUs - f + 1, durUs - f / 2, durUs - f / 4]) raw.push(Math.floor(p));
  }
  return [...new Set(raw.filter((x) => x >= 0 && x <= durUs))].sort((a, b) => a - b);
}

interface Setup { label: string; gainDb: number; trackDb: number; fadeInUs: number; fadeOutUs: number; durUs: number }

// Every setup is valid for the store: fadeIn + fadeOut <= durUs (FADE_TOO_LONG, project-constraints.ts).
const SETUPS: Setup[] = [
  { label: 'unity_no_fades', gainDb: 0, trackDb: 0, fadeInUs: 0, fadeOutUs: 0, durUs: 10 * S },
  { label: 'gain_minus6_track_plus3_no_fades', gainDb: -6, trackDb: 3, fadeInUs: 0, fadeOutUs: 0, durUs: 10 * S },
  { label: 'fade_in_only_2s', gainDb: 0, trackDb: 0, fadeInUs: 2 * S, fadeOutUs: 0, durUs: 10 * S },
  { label: 'fade_out_only_3s_with_gain', gainDb: -6, trackDb: 0, fadeInUs: 0, fadeOutUs: 3 * S, durUs: 10 * S },
  { label: 'fade_in_1s_and_out_2s_apart', gainDb: 3, trackDb: -9, fadeInUs: 1 * S, fadeOutUs: 2 * S, durUs: 10 * S },
  { label: 'fade_in_4s_plus_out_6s_equals_clip_length', gainDb: -6, trackDb: 0, fadeInUs: 4 * S, fadeOutUs: 6 * S, durUs: 10 * S },
  { label: 'fade_in_plus_out_equals_clip_length_odd_microseconds', gainDb: 0, trackDb: 2, fadeInUs: 3_333_333, fadeOutUs: 3_666_668, durUs: 7_000_001 },
  { label: 'fade_in_is_the_whole_clip', gainDb: 0, trackDb: 0, fadeInUs: 10 * S, fadeOutUs: 0, durUs: 10 * S },
  { label: 'fade_out_is_the_whole_clip', gainDb: -12, trackDb: 0, fadeInUs: 0, fadeOutUs: 10 * S, durUs: 10 * S },
  { label: 'very_short_fades_of_one_millisecond', gainDb: 12, trackDb: 12, fadeInUs: 1000, fadeOutUs: 1000, durUs: 2 * S },
];

describe('audio gain, preview formula vs export filter chain', () => {
  for (const s of SETUPS) {
    it(`test_audioGainParity_${s.label}_export_chain_matches_preview_gain`, () => {
      // Arrange
      const clip = makeClip({ trackId: 'x', assetId: 'y', gainDb: s.gainDb, fadeInUs: s.fadeInUs, fadeOutUs: s.fadeOutUs });
      const track = makeTrack('audio', { gainDb: s.trackDb });
      const filters = audioGainFilters(clip, track, s.durUs);
      const offsets = sampleOffsets(s.fadeInUs, s.fadeOutUs, s.durUs);
      // Act
      const worst = offsets.map((o) => ({ o, diff: Math.abs(exportGain(filters, o) - clipLinearGain(clip, track, o, s.durUs)) }));
      // Assert: enough moments to mean something, and none differs by more than the rounding of `volume`
      expect(offsets.length).toBeGreaterThanOrEqual(5);
      expect(worst.filter((w) => w.diff > TOLERANCE)).toEqual([]);
    });
  }

  it('test_audioGainParity_fade_in_4s_plus_out_6s_equals_clip_length_hits_known_values_on_both_sides', () => {
    // Arrange: 10 s clip, 4 s in, 6 s out, 0 dB: the two ramps touch at 4 s and nothing is flat
    const clip = makeClip({ trackId: 'x', assetId: 'y', fadeInUs: 4 * S, fadeOutUs: 6 * S });
    const track = makeTrack('audio', { gainDb: 0 });
    const filters = audioGainFilters(clip, track, 10 * S);
    const expected: Array<[number, number]> = [[0, 0], [2 * S, 0.5], [4 * S, 1], [7 * S, 0.5], [10 * S, 0]];
    // Act
    const exported = expected.map(([o]) => exportGain(filters, o));
    const previewed = expected.map(([o]) => clipLinearGain(clip, track, o, 10 * S));
    // Assert: the model is not trivially equal to the formula, it reproduces known points
    expect(filters).toHaveLength(2);
    expected.forEach(([, want], i) => {
      expect(Math.abs((exported[i] ?? Number.NaN) - want)).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs((previewed[i] ?? Number.NaN) - want)).toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it('test_audioGainParity_filter_that_the_model_does_not_know_is_rejected', () => {
    // Arrange: a curve other than tri (for example qsin) is not a straight ramp, the parity claim would be void
    const changed = 'afade=t=in:st=0.000000:d=1.000000:curve=qsin';
    // Act + Assert
    expect(() => factorAt(changed, 0.5)).toThrow('filter not modelled');
  });
});
