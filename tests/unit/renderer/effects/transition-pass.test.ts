// P12b preview side of transitions: the incoming clip of a crossfade in force is drawn with weight k/N over the outgoing one at full opacity
// (D5), and a fade takes the clip to black with the same frame factors the export's `fade` uses (D4). Stale crossfades are hard cuts.
import { describe, expect, it } from 'vitest';
import type { ProjectV1, Transition } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { frameToUs } from '@shared/time';
import { transitionStateAt } from '../../../../src/renderer/preview-engine/passes/transition-pass';
import { makeAsset, makeClip, makeProject, makeTrack, makeTransition } from '../../../support/project-builder';

const S = 1_000_000;
const at = (frame: number): number => frameToUs(frame, 30);

/** A 0-3 s and B (3 s long) at `bStartUs`, one video track, `transitions` built from their ids. */
function scene(bStartUs: number, make: (a: string, b: string, track: string) => Transition[]) {
  const asset = makeAsset();
  const v = makeTrack('video');
  const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 3 * S });
  const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: bStartUs, sourceOutUs: 3 * S });
  const project: ProjectV1 = makeProject({ assets: [asset], tracks: [v], clips: [a, b], transitions: make(a.id, b.id, v.id) });
  return { a, b, project, idx: buildTimelineIndex(project) };
}
const crossfade = (d: number) => (a: string, b: string, track: string) => [makeTransition({ trackId: track, kind: 'crossfade', fromClipId: a, toClipId: b, durationUs: d })];

describe('transitionStateAt crossfade', () => {
  it('test_transitionStateAt_crossfade_to_clip_frame15_opacity_0_5', () => {
    // Arrange: B starts at 2 s, d = 1 s; frame 75 is frame 15 of the overlap
    const { b, project, idx } = scene(2 * S, crossfade(S));
    // Act
    const state = transitionStateAt(project, idx, b, at(75));
    // Assert
    expect(state.opacity).toBeCloseTo(0.5, 6);
    expect(state.blackMix).toBe(0);
  });

  it('test_transitionStateAt_crossfade_from_clip_opacity_1', () => {
    // Arrange
    const { a, project, idx } = scene(2 * S, crossfade(S));
    // Act
    const state = transitionStateAt(project, idx, a, at(75));
    // Assert: the outgoing clip stays opaque underneath
    expect(state).toEqual({ opacity: 1, blackMix: 0 });
  });

  it('test_transitionStateAt_crossfade_to_clip_first_frame_0_and_after_overlap_1', () => {
    // Arrange
    const { b, project, idx } = scene(2 * S, crossfade(S));
    // Act + Assert: frame 60 is pure A (weight 0), frame 90 and later pure B
    expect(transitionStateAt(project, idx, b, at(60)).opacity).toBe(0);
    expect(transitionStateAt(project, idx, b, at(90)).opacity).toBe(1);
    expect(transitionStateAt(project, idx, b, at(120)).opacity).toBe(1);
  });

  it('test_transitionStateAt_stale_crossfade_opacity_1', () => {
    // Arrange: the record says 1 s but B starts where A ends: a hard cut
    const { b, project, idx } = scene(3 * S, crossfade(S));
    // Act
    const state = transitionStateAt(project, idx, b, at(95));
    // Assert
    expect(state).toEqual({ opacity: 1, blackMix: 0 });
  });
});

describe('transitionStateAt fades', () => {
  const fades = (inUs: number, outUs: number) => (a: string, _b: string, track: string) => [
    ...(inUs > 0 ? [makeTransition({ trackId: track, kind: 'fadeFromBlack' as const, fromClipId: null, toClipId: a, durationUs: inUs })] : []),
    ...(outUs > 0 ? [makeTransition({ trackId: track, kind: 'fadeToBlack' as const, fromClipId: a, toClipId: null, durationUs: outUs })] : []),
  ];

  it('test_transitionStateAt_fadeFromBlack_frame0_blackMix_1', () => {
    // Arrange: A fades in over 1 s (30 frames)
    const { a, project, idx } = scene(5 * S, fades(S, 0));
    // Act
    const first = transitionStateAt(project, idx, a, at(0));
    const middle = transitionStateAt(project, idx, a, at(15));
    const full = transitionStateAt(project, idx, a, at(29));
    // Assert: black at frame 0, 1 - 15/29 at frame 15, none from frame 29 on; opacity untouched
    expect(first).toEqual({ opacity: 1, blackMix: 1 });
    expect(middle.blackMix).toBeCloseTo(1 - 15 / 29, 9);
    expect(full.blackMix).toBe(0);
  });

  it('test_transitionStateAt_fadeToBlack_last_frame_blackMix_1', () => {
    // Arrange: A is 90 frames, fades out over the last 30
    const { a, project, idx } = scene(5 * S, fades(0, S));
    // Act
    const last = transitionStateAt(project, idx, a, at(89));
    const start = transitionStateAt(project, idx, a, at(60));
    const before = transitionStateAt(project, idx, a, at(30));
    // Assert
    expect(last.blackMix).toBe(1);
    expect(start.blackMix).toBe(0);
    expect(before.blackMix).toBe(0);
  });

  it('test_transitionStateAt_fade_time_inside_a_frame_uses_that_frame', () => {
    // Arrange: 10 ms is still frame 0 at 30 fps
    const { a, project, idx } = scene(5 * S, fades(S, 0));
    // Act
    const state = transitionStateAt(project, idx, a, 10_000);
    // Assert
    expect(state.blackMix).toBe(1);
  });

  it('test_transitionStateAt_fade_of_one_frame_is_ignored', () => {
    // Arrange: 1 frame is below the 2-frame minimum the export also ignores
    const { a, project, idx } = scene(5 * S, fades(33_333, 0));
    // Act + Assert
    expect(transitionStateAt(project, idx, a, at(0))).toEqual({ opacity: 1, blackMix: 0 });
  });

  it('test_transitionStateAt_clip_without_transitions_is_identity', () => {
    // Arrange
    const { a, project, idx } = scene(5 * S, () => []);
    // Act + Assert
    expect(transitionStateAt(project, idx, a, at(10))).toEqual({ opacity: 1, blackMix: 0 });
  });
});
