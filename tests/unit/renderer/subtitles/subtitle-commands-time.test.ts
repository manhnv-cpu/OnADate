// Cue times through the real project store: a new cue sits on the frame grid (tester gap SC16), and a start typed past the cue's end
// moves the whole cue and keeps its duration (owner decision D5, 2026-11-28), while an end before the start stays refused.
import { describe, expect, it } from 'vitest';
import type { SubtitleCue } from '@shared/project/project-types';
import { snapToFrameUs } from '@shared/time';
import { addCueCommand, updateCueCommand } from '../../../../src/renderer/features/subtitles/subtitle-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;
function open(cues: SubtitleCue[] = []) {
  const sub = makeTrack('subtitle', { order: 0 });
  const store = createProjectStore();
  store.load(makeProject({ tracks: [sub], subtitleCues: cues.map((c) => ({ ...c, trackId: sub.id })) }), null);
  return { store, sub, cue: () => store.getState().project?.subtitleCues[0] };
}

describe('cue times', () => {
  it('test_addCue_off_grid_playhead_puts_the_cue_on_the_frame_grid', () => {
    // Arrange: a playhead between two frames (1.01 s = frame 30.3 at 30 fps)
    const { store, sub, cue } = open();
    const fps = store.getState().project?.settings.fps ?? 30;
    // Act
    store.apply(addCueCommand(sub.id, 1_010_000));
    // Assert: on the grid, still 2 s long
    expect(cue()?.startUs).toBe(snapToFrameUs(1_010_000, fps));
    expect(cue()?.startUs).not.toBe(1_010_000);
    expect((cue()?.endUs ?? 0) - (cue()?.startUs ?? 0)).toBe(2 * S);
  });

  it('test_updateCue_start_past_the_end_shifts_the_cue_keeping_its_duration_in_one_undo_step', () => {
    // Arrange: a cue at 1-2.5 s
    const { store, cue } = open([makeCue({ trackId: 'x', startUs: 1 * S, endUs: 2_500_000 })]);
    // Act: the user types a start of 5 s
    const result = store.apply(updateCueCommand(cue()?.id ?? '', { startUs: 5 * S }));
    // Assert: 5-6.5 s; one undo puts it back at 1-2.5 s
    expect(result.ok).toBe(true);
    expect([cue()?.startUs, cue()?.endUs]).toEqual([5 * S, 6_500_000]);
    store.undo();
    expect([cue()?.startUs, cue()?.endUs]).toEqual([1 * S, 2_500_000]);
  });

  it('test_updateCue_start_exactly_at_the_end_shifts_and_a_start_before_the_end_trims', () => {
    // Arrange
    const a = open([makeCue({ trackId: 'x', startUs: 1 * S, endUs: 2 * S })]);
    const b = open([makeCue({ trackId: 'x', startUs: 1 * S, endUs: 2 * S })]);
    // Act
    a.store.apply(updateCueCommand(a.cue()?.id ?? '', { startUs: 2 * S }));
    b.store.apply(updateCueCommand(b.cue()?.id ?? '', { startUs: 1_500_000 }));
    // Assert: at the end = past it (shift); inside the cue = trim, as before
    expect([a.cue()?.startUs, a.cue()?.endUs]).toEqual([2 * S, 3 * S]);
    expect([b.cue()?.startUs, b.cue()?.endUs]).toEqual([1_500_000, 2 * S]);
  });

  it('test_updateCue_shift_past_60_minutes_is_refused_by_the_timeline_rule', () => {
    // Arrange: a 1 s cue; shifting it to start at 59:59.5 would end after 60 minutes
    const { store, cue } = open([makeCue({ trackId: 'x', startUs: 1 * S, endUs: 2 * S })]);
    // Act
    const result = store.apply(updateCueCommand(cue()?.id ?? '', { startUs: 3_599_500_000 }));
    // Assert: refused with the timeline's code, nothing changed
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result.ok ? null : result.error.details)).toContain('TIMELINE_TOO_LONG');
    expect([cue()?.startUs, cue()?.endUs]).toEqual([1 * S, 2 * S]);
  });

  it('test_updateCue_end_before_start_is_still_refused', () => {
    // Arrange
    const { store, cue } = open([makeCue({ trackId: 'x', startUs: 3 * S, endUs: 4 * S })]);
    // Act
    const result = store.apply(updateCueCommand(cue()?.id ?? '', { endUs: 2 * S }));
    // Assert
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result.ok ? null : result.error.details)).toContain('ZERO_LENGTH');
  });
});
