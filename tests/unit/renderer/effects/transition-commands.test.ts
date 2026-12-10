// P12b (FR-024, FR-025): the transition edit commands through the real project store. One command = one undo step; a crossfade moves the
// clip it fades into (and everything after it on the track) so the overlap is exactly its duration (D5, D7); durations are whole frames, >= 2.
import { describe, expect, it } from 'vitest';
import type { ProjectV1, Transition } from '@shared/project/project-types';
import { nextAdjacentClip, setClipTransitionCommand } from '../../../../src/renderer/features/effects/transition-commands';
import { makeClip } from '../../../support/project-builder';
import { clipsOf, loadedStore } from '../timeline/timeline-fixtures';

const S = 1_000_000;
const startsOf = (store: ReturnType<typeof loadedStore>['store'], trackId: string): number[] => clipsOf(store, trackId).map((c) => c.timelineStartUs);
const transitionsOf = (store: ReturnType<typeof loadedStore>['store']): Transition[] => store.getState().project?.transitions ?? [];

describe('setClipTransitionCommand crossfade', () => {
  it('test_setCrossfade_1s_shifts_next_and_later_clips_on_track_left_1s', () => {
    // Arrange: A 0-4, B 4-8, C 8-12 s on V1
    const { store, clipA, clipB, v1 } = loadedStore();
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Assert
    expect(r.ok).toBe(true);
    expect(startsOf(store, v1.id)).toEqual([0, 3 * S, 7 * S]);
    expect(transitionsOf(store)).toEqual([{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: S }]);
  });

  it('test_setCrossfade_change_to_0_5s_shifts_right_0_5s', () => {
    // Arrange: a 1 s crossfade is in place
    const { store, clipA, v1 } = loadedStore();
    store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', 500_000));
    // Assert: same transition updated, B and C moved back by half a second
    expect(r.ok).toBe(true);
    expect(startsOf(store, v1.id)).toEqual([0, 3_500_000, 7_500_000]);
    expect(transitionsOf(store)).toHaveLength(1);
    expect(transitionsOf(store)[0]?.durationUs).toBe(500_000);
  });

  it('test_setCrossfade_0_removes_and_restores_positions', () => {
    // Arrange
    const { store, clipA, v1 } = loadedStore();
    store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', 0));
    // Assert
    expect(r.ok).toBe(true);
    expect(startsOf(store, v1.id)).toEqual([0, 4 * S, 8 * S]);
    expect(transitionsOf(store)).toEqual([]);
  });

  it('test_setCrossfade_longer_than_half_shorter_clip_rejected_project_unchanged', () => {
    // Arrange: both clips are 4 s: 2 s is the most
    const { store, clipA, v1 } = loadedStore();
    const before = store.getState().project;
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', 2_500_000));
    // Assert: refused by the store, nothing moved, nothing recorded
    expect(r.ok).toBe(false);
    expect(store.getState().project).toBe(before);
    expect(startsOf(store, v1.id)).toEqual([0, 4 * S, 8 * S]);
  });

  it('test_setCrossfade_no_adjacent_next_clip_throws', () => {
    const { store, clipC } = loadedStore();
    // Act
    const r = store.apply(setClipTransitionCommand(clipC.id, 'crossfade', S));
    // Assert
    expect(r.ok).toBe(false);
    expect(transitionsOf(store)).toEqual([]);
  });

  it('test_setCrossfade_next_clip_not_touching_throws', () => {
    // Arrange: a gap of 1 s between A and B
    const { store, clipA, clipB, v1 } = loadedStore();
    store.apply({ label: 'gap', run: (d) => void (d.clips.filter((c) => c.timelineStartUs >= clipB.timelineStartUs).forEach((c) => (c.timelineStartUs += S))) });
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Assert
    expect(r.ok).toBe(false);
    expect(startsOf(store, v1.id)).toEqual([0, 5 * S, 9 * S]);
  });

  it('test_setCrossfade_one_undo_restores_positions', () => {
    // Arrange
    const { store, clipA, v1 } = loadedStore();
    store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Act: a single undo
    store.undo();
    // Assert
    expect(startsOf(store, v1.id)).toEqual([0, 4 * S, 8 * S]);
    expect(transitionsOf(store)).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_setCrossfade_clip_ends_one_us_before_next_start_still_adjacent_and_overlap_exact', () => {
    // Arrange: 30 fps clips can leave a 1 us gap (frameToUs(1) + frameToUs(1) != frameToUs(2))
    const { store, clipA, clipB, v1 } = loadedStore();
    store.apply({ label: 'nudge', run: (d) => void (d.clips.filter((c) => c.timelineStartUs >= clipB.timelineStartUs).forEach((c) => (c.timelineStartUs += 1))) });
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Assert: B starts exactly 1 s before A's end (the store's overlap rule holds); C moved with it by the same amount
    expect(r.ok).toBe(true);
    expect(startsOf(store, v1.id)).toEqual([0, 3 * S, 7 * S]);
  });

  it('test_setCrossfade_other_tracks_do_not_move', () => {
    // Arrange: a clip of V2 that starts after the seam
    const { store, clipA, v2, asset } = loadedStore();
    const other = makeClip({ trackId: v2.id, assetId: asset.id, timelineStartUs: 5 * S });
    store.apply({ label: 'v2 clip', run: (d) => void d.clips.push(other) });
    // Act
    store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    // Assert
    expect(startsOf(store, v2.id)).toEqual([5 * S]);
  });
});

describe('setClipTransitionCommand fades', () => {
  it('test_setFadeToBlack_twice_keeps_one_transition', () => {
    // Arrange
    const { store, clipA, v1 } = loadedStore();
    // Act
    store.apply(setClipTransitionCommand(clipA.id, 'fadeToBlack', S));
    store.apply(setClipTransitionCommand(clipA.id, 'fadeToBlack', 500_000));
    // Assert: one record, the clips did not move
    expect(transitionsOf(store)).toEqual([{ id: expect.any(String), trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipA.id, toClipId: null, durationUs: 500_000 }]);
    expect(startsOf(store, v1.id)).toEqual([0, 4 * S, 8 * S]);
  });

  it('test_setFadeFromBlack_references_the_clip_as_to_and_zero_removes_it', () => {
    // Arrange
    const { store, clipB } = loadedStore();
    store.apply(setClipTransitionCommand(clipB.id, 'fadeFromBlack', S));
    // Act + Assert
    expect(transitionsOf(store)[0]).toMatchObject({ kind: 'fadeFromBlack', fromClipId: null, toClipId: clipB.id, durationUs: S });
    store.apply(setClipTransitionCommand(clipB.id, 'fadeFromBlack', 0));
    expect(transitionsOf(store)).toEqual([]);
  });

  it('test_setFade_fade_in_and_out_on_one_clip_are_two_transitions', () => {
    // Arrange
    const { store, clipA } = loadedStore();
    // Act
    store.apply(setClipTransitionCommand(clipA.id, 'fadeFromBlack', S));
    store.apply(setClipTransitionCommand(clipA.id, 'fadeToBlack', S));
    // Assert
    expect(transitionsOf(store).map((t) => t.kind).sort()).toEqual(['fadeFromBlack', 'fadeToBlack']);
  });

  it('test_setTransition_duration_snapped_to_frame_grid_min_2_frames', () => {
    // Arrange
    const { store, clipA } = loadedStore();
    const set = (d: number): number | undefined => {
      store.apply(setClipTransitionCommand(clipA.id, 'fadeFromBlack', d));
      return transitionsOf(store)[0]?.durationUs;
    };
    // Act + Assert: 40 ms is 1.2 frames -> the minimum of 2 frames; 1.000001 s -> exactly 30 frames; 0.5 s -> 15 frames
    expect(set(40_000)).toBe(66_667);
    expect(set(1_000_001)).toBe(S);
    expect(set(500_000)).toBe(500_000);
  });

  it('test_setFade_longer_than_clip_rejected_project_unchanged', () => {
    // Arrange: A is 4 s
    const { store, clipA } = loadedStore();
    const before = store.getState().project;
    // Act
    const r = store.apply(setClipTransitionCommand(clipA.id, 'fadeToBlack', 4_500_000));
    // Assert
    expect(r.ok).toBe(false);
    expect(store.getState().project).toBe(before);
  });

  it('test_setFade_audio_clip_or_missing_clip_throws', () => {
    // Arrange: a clip on the audio track and an id that does not exist
    const { store, a1, asset } = loadedStore();
    const audioClip = makeClip({ trackId: a1.id, assetId: asset.id });
    store.apply({ label: 'audio clip', run: (d) => void d.clips.push(audioClip) });
    // Act
    const onAudio = store.apply(setClipTransitionCommand(audioClip.id, 'fadeToBlack', S));
    const missing = store.apply(setClipTransitionCommand('nope', 'fadeToBlack', S));
    // Assert
    expect(onAudio.ok).toBe(false);
    expect(missing.ok).toBe(false);
  });
});

describe('nextAdjacentClip', () => {
  it('test_nextAdjacentClip_touching_clip_found_last_or_gap_none', () => {
    // Arrange
    const { store, clipA, clipB, clipC } = loadedStore();
    const project = (): Pick<ProjectV1, 'clips'> => ({ clips: store.getState().project?.clips ?? [] });
    // Act + Assert
    expect(nextAdjacentClip(project(), clipA.id)?.id).toBe(clipB.id);
    expect(nextAdjacentClip(project(), clipC.id)).toBeUndefined();
    store.apply(setClipTransitionCommand(clipA.id, 'crossfade', S));
    expect(nextAdjacentClip(project(), clipA.id)).toBeUndefined(); // B now overlaps A: the crossfade, not an adjacency
    expect(nextAdjacentClip(project(), 'nope')).toBeUndefined();
  });
});
