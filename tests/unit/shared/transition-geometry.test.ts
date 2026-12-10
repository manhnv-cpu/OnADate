// P12b geometry (D4, D5): which crossfades are in force, how many frames a fade covers, and the black / blend weights the preview and
// the export agree on. Pure functions, no I/O.
import { describe, expect, it } from 'vitest';
import { activeCrossfadesByTo, blackFactorAtFrame, crossfadeWeightAt, fadeDurationUs, fadeFrames } from '@shared/transition-geometry';
import { makeAsset, makeClip, makeProject, makeTrack, makeTransition } from '../../support/project-builder';

const S = 1_000_000;

/** A 0-3 s, B starting at `bStartUs` (3 s long), one crossfade A -> B of `d`, all on one video track. */
function pair(bStartUs: number, d: number) {
  const v = makeTrack('video');
  const asset = makeAsset();
  const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 3 * S });
  const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: bStartUs, sourceOutUs: 3 * S });
  const t = makeTransition({ trackId: v.id, kind: 'crossfade', fromClipId: a.id, toClipId: b.id, durationUs: d });
  return { a, b, t, project: makeProject({ assets: [asset], tracks: [v], clips: [a, b], transitions: [t] }) };
}

describe('activeCrossfadesByTo', () => {
  it('test_activeCrossfades_overlap_equals_duration_is_active', () => {
    // Arrange: A ends at 3 s, B starts at 2 s, d = 1 s
    const { a, b, t, project } = pair(2 * S, S);
    // Act
    const map = activeCrossfadesByTo(project);
    // Assert
    expect(map.get(b.id)).toEqual({ id: t.id, fromClipId: a.id, toClipId: b.id, durationUs: S });
    expect(map.size).toBe(1);
  });

  it('test_activeCrossfades_clips_moved_apart_inactive', () => {
    // Arrange: B moved to 3 s: no overlap left, the record is stale (D5)
    const { project } = pair(3 * S, S);
    // Act + Assert
    expect(activeCrossfadesByTo(project).size).toBe(0);
  });

  it('test_activeCrossfades_overlap_longer_than_duration_inactive', () => {
    // Arrange: overlap 1.5 s but the record says 1 s
    const { project } = pair(1.5 * S, S);
    // Act + Assert
    expect(activeCrossfadesByTo(project).size).toBe(0);
  });

  it('test_activeCrossfades_clips_on_different_tracks_inactive', () => {
    // Arrange: same times, B moved to another track
    const { b, project } = pair(2 * S, S);
    b.trackId = makeTrack('video').id;
    // Act + Assert
    expect(activeCrossfadesByTo(project).size).toBe(0);
  });

  it('test_activeCrossfades_fade_kinds_are_not_crossfades', () => {
    // Arrange
    const { a, b, project } = pair(2 * S, S);
    project.transitions = [makeTransition({ trackId: a.trackId, kind: 'fadeToBlack', fromClipId: a.id, toClipId: null, durationUs: S }), makeTransition({ trackId: b.trackId, kind: 'fadeFromBlack', fromClipId: null, toClipId: b.id, durationUs: S })];
    // Act + Assert
    expect(activeCrossfadesByTo(project).size).toBe(0);
  });
});

describe('fadeDurationUs / fadeFrames', () => {
  it('test_fadeDuration_picks_the_transition_of_that_clip_and_kind_else_0', () => {
    // Arrange
    const { a, b, project } = pair(3 * S, S);
    const out = makeTransition({ trackId: a.trackId, kind: 'fadeToBlack', fromClipId: a.id, toClipId: null, durationUs: 2 * S });
    const into = makeTransition({ trackId: b.trackId, kind: 'fadeFromBlack', fromClipId: null, toClipId: b.id, durationUs: 500_000 });
    // Act + Assert
    expect(fadeDurationUs([out, into], a.id, 'fadeToBlack')).toBe(2 * S);
    expect(fadeDurationUs([out, into], b.id, 'fadeFromBlack')).toBe(500_000);
    expect(fadeDurationUs([out, into], a.id, 'fadeFromBlack')).toBe(0);
    expect(fadeDurationUs([out, into], b.id, 'fadeToBlack')).toBe(0);
    expect(project.clips).toHaveLength(2);
  });

  it('test_fadeFrames_one_frame_returns_0', () => {
    // Arrange + Act + Assert: 1 frame at 30 fps = 33 333 us is below the 2-frame minimum
    expect(fadeFrames(33_333, 30)).toBe(0);
    expect(fadeFrames(0, 30)).toBe(0);
  });

  it('test_fadeFrames_one_second_is_the_frame_count_of_the_fps', () => {
    // Arrange + Act + Assert
    expect(fadeFrames(S, 30)).toBe(30);
    expect(fadeFrames(S, 60)).toBe(60);
    expect(fadeFrames(66_667, 30)).toBe(2);
  });
});

describe('blackFactorAtFrame', () => {
  it('test_blackFactor_fadein_n30_frame0_0_frame29_1', () => {
    // Arrange: a 90-frame piece with a 30-frame fade-in, no fade-out
    // Act + Assert
    expect(blackFactorAtFrame(0, 90, 30, 0)).toBe(0);
    expect(blackFactorAtFrame(29, 90, 30, 0)).toBe(1);
    expect(blackFactorAtFrame(89, 90, 30, 0)).toBe(1);
    expect(blackFactorAtFrame(14.5, 90, 30, 0)).toBeCloseTo(0.5, 6);
  });

  it('test_blackFactor_fadeout_n30_last_frame_0_frame_F_minus_30_is_1', () => {
    // Arrange: F = 90
    // Act + Assert
    expect(blackFactorAtFrame(89, 90, 0, 30)).toBe(0);
    expect(blackFactorAtFrame(60, 90, 0, 30)).toBe(1);
    expect(blackFactorAtFrame(0, 90, 0, 30)).toBe(1);
  });

  it('test_blackFactor_both_fades_multiply', () => {
    // Arrange: 60 frames, fade-in 30 and fade-out 30 overlap in the middle
    // Act
    const mid = blackFactorAtFrame(14.5, 60, 30, 30);
    // Assert: in = 0.5, out = (59 - 14.5) / 29 clamped to 1 -> 0.5
    expect(mid).toBeCloseTo(0.5, 6);
    expect(blackFactorAtFrame(0, 60, 30, 30)).toBe(0);
    expect(blackFactorAtFrame(59, 60, 30, 30)).toBe(0);
  });

  it('test_blackFactor_fade_of_one_frame_is_ignored', () => {
    // Arrange + Act + Assert: N < 2 means no fade (fadeFrames returns 0 for it)
    expect(blackFactorAtFrame(0, 90, 1, 1)).toBe(1);
  });
});

describe('crossfadeWeightAt', () => {
  it('test_crossfadeWeight_frame15_of_30_is_0_5', () => {
    // Arrange: B starts at 2 s, d = 1 s; frame 15 of the overlap = 2.5 s
    // Act + Assert
    expect(crossfadeWeightAt(2_500_000, 2 * S, S)).toBeCloseTo(0.5, 9);
  });

  it('test_crossfadeWeight_clamped_to_0_1_outside_the_overlap', () => {
    // Arrange + Act + Assert
    expect(crossfadeWeightAt(1 * S, 2 * S, S)).toBe(0);
    expect(crossfadeWeightAt(2 * S, 2 * S, S)).toBe(0);
    expect(crossfadeWeightAt(3 * S, 2 * S, S)).toBe(1);
    expect(crossfadeWeightAt(5 * S, 2 * S, S)).toBe(1);
  });
});
