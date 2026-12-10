// Gain and fades in the export audio pass (FR-020, FR-022, D1/D2). No FFmpeg: the graph is data, these tests read it.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { audioGainFilters } from '@shared/export-compiler/stages/audio-gain-stage';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;
const track = (gainDb = 0) => makeTrack('audio', { gainDb });
const clipOf = (over: Partial<ReturnType<typeof makeClip>> = {}) => makeClip({ trackId: 'x', assetId: 'y', ...over });

describe('audioGainFilters', () => {
  it('test_audioGainStage_unity_no_fades_emits_nothing', () => {
    // Arrange + Act
    const filters = audioGainFilters(clipOf(), track(), 4 * S);
    // Assert
    expect(filters).toEqual([]);
  });

  it('test_audioGainStage_clip_minus6_emits_volume_0_501187', () => {
    // Arrange + Act
    const filters = audioGainFilters(clipOf({ gainDb: -6 }), track(), 4 * S);
    // Assert: a linear factor with 6 decimals, never "-6dB"
    expect(filters).toEqual(['volume=volume=0.501187']);
  });

  it('test_audioGainStage_clip_and_track_gain_add_in_db', () => {
    // Arrange + Act
    const cancel = audioGainFilters(clipOf({ gainDb: -6 }), track(6), 4 * S);
    const sum = audioGainFilters(clipOf({ gainDb: 3 }), track(3), 4 * S);
    // Assert: -6 + 6 = 0 dB emits nothing; 3 + 3 = 6 dB is 1.995262
    expect(cancel).toEqual([]);
    expect(sum).toEqual(['volume=volume=1.995262']);
  });

  it('test_audioGainStage_fades_emit_afade_in_st0_and_out_ending_at_durUs', () => {
    // Arrange + Act: 1 s in, 2 s out on a 10 s clip
    const filters = audioGainFilters(clipOf({ fadeInUs: 1 * S, fadeOutUs: 2 * S }), track(), 10 * S);
    // Assert
    expect(filters).toEqual(['afade=t=in:st=0.000000:d=1.000000:curve=tri', 'afade=t=out:st=8.000000:d=2.000000:curve=tri']);
  });

  it('test_audioGainStage_fadeout_longer_than_durUs_clamped', () => {
    // Arrange + Act
    const filters = audioGainFilters(clipOf({ fadeOutUs: 20 * S }), track(), 10 * S);
    // Assert: the ramp starts at 0 and lasts the whole clip
    expect(filters).toEqual(['afade=t=out:st=0.000000:d=10.000000:curve=tri']);
  });

  it('test_audioGainStage_fadein_longer_than_durUs_clamped', () => {
    // Arrange + Act: mirror of the fade-out case; the store's FADE_TOO_LONG should keep this out, the stage is the second net
    const filters = audioGainFilters(clipOf({ fadeInUs: 20 * S }), track(), 10 * S);
    // Assert: the ramp lasts the whole clip, not 20 s (a 20 s ramp would never reach 1 inside the clip)
    expect(filters).toEqual(['afade=t=in:st=0.000000:d=10.000000:curve=tri']);
  });

  it('test_audioGainStage_gain_and_fades_order_is_volume_then_fade_in_then_fade_out', () => {
    // Arrange + Act
    const filters = audioGainFilters(clipOf({ gainDb: -6, fadeInUs: S, fadeOutUs: S }), track(), 10 * S);
    // Assert
    expect(filters.map((f) => f.split('=')[0])).toEqual(['volume', 'afade', 'afade']);
  });

  it('test_audioGainStage_extreme_gains_stay_valid_numbers_without_exponent', () => {
    // Arrange + Act
    const low = audioGainFilters(clipOf({ gainDb: -60 }), track(-60), 4 * S);
    const high = audioGainFilters(clipOf({ gainDb: 12 }), track(12), 4 * S);
    // Assert: -120 dB = 0.000001, +24 dB = 15.848932
    expect(low).toEqual(['volume=volume=0.000001']);
    expect(high).toEqual(['volume=volume=15.848932']);
  });

  it('test_audioGainStage_non_finite_gain_or_fade_throws_range_error', () => {
    // Arrange + Act + Assert
    expect(() => audioGainFilters(clipOf({ gainDb: Number.NaN }), track(), 4 * S)).toThrow(RangeError);
    expect(() => audioGainFilters(clipOf({ fadeInUs: Number.POSITIVE_INFINITY }), track(), 4 * S)).toThrow(RangeError);
    expect(() => audioGainFilters(clipOf({ fadeOutUs: Number.NaN }), track(), 4 * S)).toThrow(RangeError);
  });

  it('test_audioGainStage_graph_passes_validateFilterScript', () => {
    // Arrange: every filter the stage can write, in one chain
    const filters = audioGainFilters(clipOf({ gainDb: -7.5, fadeInUs: 1_250_000, fadeOutUs: 333_333 }), track(2), 10 * S);
    // Act
    const verdict = validateFilterScript(`[0:a]${filters.join(',')}[l0]`);
    // Assert
    expect(filters).toHaveLength(3);
    expect(verdict.ok).toBe(true);
  });
});

describe('audio pass of compileExport', () => {
  const setup = (gainDb: number, muted: boolean) => {
    const asset = makeAsset();
    const a1 = makeTrack('audio', { gainDb, muted });
    const clip = makeClip({ trackId: a1.id, assetId: asset.id, sourceOutUs: 3 * S, timelineStartUs: 1 * S, gainDb: -6, fadeOutUs: 1 * S });
    const project = makeProject({ assets: [asset], tracks: [a1], clips: [clip] });
    return compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.m4a' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  };

  it('test_compileExport_audio_clip_gain_and_fade_out_end_on_the_grid_clip_end', () => {
    // Arrange + Act (the clip sits 1 s into the timeline, so the leading gap filter follows the fade)
    const r = setup(0, false);
    // Assert: the fade-out ends where the clip's 3 s input window ends, and the whole graph is allowed
    expect(r.ok).toBe(true);
    const graph = r.ok ? r.data.audio?.filterGraph : undefined;
    expect(graph).toContain('volume=volume=0.501187,afade=t=out:st=2.000000:d=1.000000:curve=tri,adelay=delays=48000S:all=1,asetpts=expr=N/SR/TB');
    expect(validateFilterScript(graph ?? '').ok).toBe(true);
  });

  it('test_compileExport_clip_on_muted_track_has_no_audio_pass', () => {
    // Arrange + Act
    const r = setup(0, true);
    // Assert: Q-S1, nothing audible means no audio pass and no anullsrc
    expect(r.ok).toBe(true);
    expect(r.ok ? r.data.audio : 'failed').toBeNull();
  });
});
