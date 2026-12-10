import { describe, expect, it } from 'vitest';
import {
  addTrackCommand,
  deleteItemsCommand,
  placeClipCommand,
  setTrackFlagsCommand,
} from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { clipsOf, loadedStore } from './timeline-fixtures';

describe('delete', () => {
  it('test_delete_B_with_ripple_C_starts_at_A_end', () => {
    // Arrange: A 0..4, B 4..8, C 8..12
    const { store, clipA, clipB, clipC, v1 } = loadedStore();
    // Act: AC-014
    const result = store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true));
    // Assert
    expect(result.ok).toBe(true);
    const clips = clipsOf(store, v1.id);
    expect(clips.map((c) => c.id)).toEqual([clipA.id, clipC.id]);
    expect(clips[1]?.timelineStartUs).toBe(clips[0]!.timelineStartUs + (clips[0]!.sourceOutUs - clips[0]!.sourceInUs));
  });

  it('test_delete_without_ripple_leaves_gap', () => {
    const { store, clipB, clipC, v1 } = loadedStore();
    store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], false));
    expect(clipsOf(store, v1.id).map((c) => c.timelineStartUs)).toEqual([0, 8_000_000]);
    expect(clipsOf(store, v1.id)[1]?.id).toBe(clipC.id);
  });

  it('test_delete_two_adjacent_with_ripple_shifts_later_by_both', () => {
    const { store, clipA, clipB, clipC, v1 } = loadedStore();
    store.apply(deleteItemsCommand([{ kind: 'clip', id: clipA.id }, { kind: 'clip', id: clipB.id }], true));
    expect(clipsOf(store, v1.id).map((c) => [c.id, c.timelineStartUs])).toEqual([[clipC.id, 0]]);
  });

  it('test_delete_ripple_keeps_gap_before_deleted_and_other_tracks_untouched', () => {
    // Arrange: a clip on V2 at 9 s must not move when V1's B is deleted
    const { store, asset, clipB, v1, v2 } = loadedStore();
    store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: 9_000_000, asset }));
    store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true));
    expect(clipsOf(store, v2.id)[0]?.timelineStartUs).toBe(9_000_000);
    expect(clipsOf(store, v1.id)[1]?.timelineStartUs).toBe(4_000_000);
  });

  it('test_delete_overlay_and_cue_with_ripple_shifts_later_ones_on_same_track', () => {
    // Arrange: two cues back to back
    const { store, cue, s1 } = loadedStore();
    store.apply({ label: 'add cue', run: (d) => void d.subtitleCues.push({ id: '00000000-0000-4000-8000-0000000000c9', trackId: s1.id, startUs: 3_000_000, endUs: 4_000_000, text: 'b' }) });
    // Act
    store.apply(deleteItemsCommand([{ kind: 'subtitleCue', id: cue.id }], true));
    // Assert
    expect(store.getState().project?.subtitleCues).toEqual([expect.objectContaining({ startUs: 1_000_000, endUs: 2_000_000 })]);
  });

  it('test_delete_clip_referenced_by_transition_with_ripple_accepted_and_transition_removed', () => {
    // Arrange: B carries a fade to black; P12b deletes the transitions that name a deleted clip, so the store has no dangling reference (REF_MISSING)
    const { store, clipB, v1 } = loadedStore();
    store.apply({ label: 'prep', run: (d) => void d.transitions.push({ id: '00000000-0000-4000-8000-0000000000f2', trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipB.id, toClipId: null, durationUs: 500_000 }) });
    // Act
    const result = store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true));
    // Assert
    expect(result.ok).toBe(true);
    expect(store.getState().project?.transitions).toEqual([]);
  });
});

describe('tracks', () => {
  it('test_addTrack_video_gets_next_order_and_name', () => {
    const { store } = loadedStore();
    store.apply(addTrackCommand('video'));
    const track = store.getState().project!.tracks.at(-1)!;
    expect(track).toMatchObject({ kind: 'video', order: 5, name: 'V3', muted: false, locked: false, hidden: false, gainDb: 0, subtitleStyle: null });
    expect(track.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('test_addTrack_subtitle_has_default_style', () => {
    const { store } = loadedStore();
    store.apply(addTrackCommand('subtitle'));
    const track = store.getState().project!.tracks.at(-1)!;
    expect(track.name).toBe('S2');
    expect(track.subtitleStyle).not.toBeNull();
  });

  it('test_setTrackFlags_changes_only_given_flags', () => {
    const { store, v1 } = loadedStore();
    store.apply(setTrackFlagsCommand(v1.id, { locked: true, hidden: true }));
    expect(store.getState().project?.tracks[0]).toMatchObject({ locked: true, hidden: true, muted: false });
    store.undo();
    expect(store.getState().project?.tracks[0]).toMatchObject({ locked: false, hidden: false });
  });

  it('test_setTrackFlags_same_values_adds_no_history_entry', () => {
    const { store, v1 } = loadedStore();
    store.apply(setTrackFlagsCommand(v1.id, { muted: false }));
    expect(store.getState().canUndo).toBe(false);
  });
});
