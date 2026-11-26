import { describe, expect, it } from 'vitest';
import {
  placeClipCommand,
  splitClipCommand,
  trimItemCommand,
} from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { frameToUs } from '../../../../src/shared/time';
import { checkProjectConstraints } from '../../../../src/shared/project/project-constraints';
import { clipsOf, loadedStore } from './timeline-fixtures';

const f = (n: number): number => frameToUs(n, 30);
const code = (r: { ok: boolean } & Record<string, unknown>): string | undefined => (r.ok ? undefined : (r.error as { code: string }).code);

describe('trim', () => {
  it('test_trim_start_15_frames_end_10_frames_updates_source_in_out', () => {
    // Arrange: B = timeline 4..8 s from source 0..4 s; AC-012 data
    const { store, clipB, v1 } = loadedStore();
    const ref = { kind: 'clip', id: clipB.id } as const;
    // Act
    const a = store.apply(trimItemCommand(ref, 'start', 4_000_000 + f(15)));
    const b = store.apply(trimItemCommand(ref, 'end', 8_000_000 - f(10)));
    // Assert
    expect([a.ok, b.ok]).toEqual([true, true]);
    const clip = clipsOf(store, v1.id)[1]!;
    expect(clip.timelineStartUs).toBe(4_000_000 + f(15));
    expect(clip.sourceInUs).toBe(f(15));
    expect(clip.sourceOutUs).toBe(4_000_000 - f(10));
    expect(clip.timelineStartUs + (clip.sourceOutUs - clip.sourceInUs)).toBe(8_000_000 - f(10));
  });

  it('test_trim_beyond_source_duration_clamped', () => {
    // Arrange: C uses source 0..4 s of a 10 s asset; its right neighbour is nothing
    const { store, clipC, v1 } = loadedStore();
    // Act: drag the end 1 hour right, the start 1 hour left
    store.apply(trimItemCommand({ kind: 'clip', id: clipC.id }, 'end', 3_600_000_000));
    store.apply(trimItemCommand({ kind: 'clip', id: clipC.id }, 'start', -3_600_000_000));
    // Assert: source stays inside 0..10 s, timeline start never negative
    const clip = clipsOf(store, v1.id)[2]!;
    expect(clip.sourceInUs).toBe(0);
    expect(clip.sourceOutUs).toBe(10_000_000);
    expect(clip.timelineStartUs).toBe(8_000_000);
  });

  it('test_trim_past_opposite_edge_keeps_one_frame_never_zero_length', () => {
    const { store, clipB, v1 } = loadedStore();
    const result = store.apply(trimItemCommand({ kind: 'clip', id: clipB.id }, 'end', 1_000_000));
    expect(result.ok).toBe(true);
    const clip = clipsOf(store, v1.id)[1]!;
    expect(clip.sourceOutUs - clip.sourceInUs).toBe(f(1));
  });

  it('test_trim_end_into_neighbour_rejected_VALIDATION_ERROR', () => {
    // A's source is 0..4 s of a 10 s asset: extending its end to 6 s runs into B (starts at 4 s)
    const { store, clipA } = loadedStore();
    const before = store.getState();
    const result = store.apply(trimItemCommand({ kind: 'clip', id: clipA.id }, 'end', 6_000_000));
    expect(code(result)).toBe('VALIDATION_ERROR');
    expect(store.getState()).toBe(before);
  });

  it('test_trim_overlay_and_cue_edges_supported_min_one_frame', () => {
    const { store, overlay, cue } = loadedStore();
    store.apply(trimItemCommand({ kind: 'textOverlay', id: overlay.id }, 'start', 1_500_000));
    store.apply(trimItemCommand({ kind: 'textOverlay', id: overlay.id }, 'end', 4_000_000));
    store.apply(trimItemCommand({ kind: 'subtitleCue', id: cue.id }, 'end', 500_000));
    const p = store.getState().project!;
    expect(p.textOverlays[0]).toMatchObject({ timelineStartUs: 1_500_000, durationUs: 2_500_000 });
    expect(p.subtitleCues[0]).toMatchObject({ startUs: 1_000_000, endUs: 1_000_000 + f(1) });
  });
});

describe('split', () => {
  it('test_split_at_playhead_creates_two_clips_out1_equals_in2', () => {
    // Arrange: V2 clip at timeline 2..8 s from source 1..7 s
    const { store, asset, v2 } = loadedStore();
    store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: 2_000_000, asset }));
    store.apply(trimItemCommand({ kind: 'clip', id: clipsOf(store, v2.id)[0]!.id }, 'start', 3_000_000));
    const target = clipsOf(store, v2.id)[0]!; // timeline 3..12 s, source 1..10 s
    // Act: AC-013
    const result = store.apply(splitClipCommand(target.id, 6_000_000));
    // Assert
    expect(result.ok).toBe(true);
    const [first, second] = clipsOf(store, v2.id);
    expect(clipsOf(store, v2.id)).toHaveLength(2);
    expect(first?.id).toBe(target.id);
    expect(first).toMatchObject({ timelineStartUs: 3_000_000, sourceInUs: 3_000_000 - 2_000_000, sourceOutUs: 4_000_000 });
    expect(second).toMatchObject({ timelineStartUs: 6_000_000, sourceInUs: 4_000_000, sourceOutUs: 10_000_000 });
    expect(first?.sourceOutUs).toBe(second?.sourceInUs);
    expect(second?.id).not.toBe(first?.id);
  });

  it('test_split_at_clip_edge_rejected_no_zero_length', () => {
    const { store, clipB } = loadedStore();
    const atStart = store.apply(splitClipCommand(clipB.id, 4_000_000));
    const atEnd = store.apply(splitClipCommand(clipB.id, 8_000_000));
    expect([code(atStart), code(atEnd)]).toEqual(['VALIDATION_ERROR', 'VALIDATION_ERROR']);
    expect(store.getState().project?.clips).toHaveLength(3);
  });

  it('test_split_outside_clip_rejected_VALIDATION_ERROR', () => {
    const { store, clipB } = loadedStore();
    expect(code(store.apply(splitClipCommand(clipB.id, 9_000_000)))).toBe('VALIDATION_ERROR');
    expect(code(store.apply(splitClipCommand(clipB.id, 1_000_000)))).toBe('VALIDATION_ERROR');
  });

  it('test_split_moves_fade_out_and_outgoing_transition_to_second_half', () => {
    // Arrange: B has fades 0.5 s each and a fade-to-black transition anchored on it
    const { store, clipB, v1 } = loadedStore();
    store.apply({
      label: 'prep',
      run: (d) => {
        const c = d.clips.find((x) => x.id === clipB.id)!;
        c.fadeInUs = 500_000;
        c.fadeOutUs = 500_000;
        d.transitions.push({ id: '00000000-0000-4000-8000-0000000000f1', trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipB.id, toClipId: null, durationUs: 500_000 });
      },
    });
    // Act
    const result = store.apply(splitClipCommand(clipB.id, 6_000_000));
    // Assert
    expect(result.ok).toBe(true);
    const [first, second] = clipsOf(store, v1.id).slice(1, 3);
    expect([first?.fadeInUs, first?.fadeOutUs]).toEqual([500_000, 0]);
    expect([second?.fadeInUs, second?.fadeOutUs]).toEqual([0, 500_000]);
    expect(store.getState().project?.transitions[0]?.fromClipId).toBe(second?.id);
    expect(checkProjectConstraints(store.getState().project!)).toEqual([]);
  });
});
