// Edit commands of the subtitle feature (FR-017, FR-018, AC-019): one EditCommand = one undo step, through the real project store.
import { describe, expect, it } from 'vitest';
import type { SubtitleCue, TextStyle } from '@shared/project/project-types';
import { addCueCommand, deleteCueCommand, importCuesCommand, setSubtitleStyleCommand, updateCueCommand } from '../../../../src/renderer/features/subtitles/subtitle-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';

const imported = (n: number): SubtitleCue[] => Array.from({ length: n }, (_, k) => ({ id: `from-main-${k}`, trackId: '', startUs: k * 2_000_000, endUs: k * 2_000_000 + 1_500_000, text: `cue ${k}` }));

function open(over: { cues?: SubtitleCue[] } = {}) {
  const sub = makeTrack('subtitle', { order: 0 });
  const other = makeTrack('subtitle', { order: 1 });
  const text = makeTrack('text', { order: 2 });
  const store = createProjectStore();
  store.load(makeProject({ tracks: [sub, other, text], subtitleCues: (over.cues ?? []).map((c) => ({ ...c, trackId: sub.id })) }), null);
  return { store, sub, other, text };
}

describe('importCuesCommand', () => {
  it('test_importCues_assigns_track_and_is_one_undo_step', () => {
    // Arrange: 100 cues from main (they carry no track yet)
    const { store, sub } = open();
    // Act
    const result = store.apply(importCuesCommand(sub.id, imported(100)));
    // Assert: all on the track, fresh unique ids, times and text kept, one history entry
    const cues = store.getState().project?.subtitleCues ?? [];
    expect(result.ok).toBe(true);
    expect(cues).toHaveLength(100);
    expect(cues.every((c) => c.trackId === sub.id)).toBe(true);
    expect(new Set(cues.map((c) => c.id)).size).toBe(100);
    expect(cues.every((c) => /^[0-9a-f-]{36}$/.test(c.id))).toBe(true);
    expect(cues.map(({ startUs, endUs, text }) => ({ startUs, endUs, text }))).toEqual(imported(100).map(({ startUs, endUs, text }) => ({ startUs, endUs, text })));
    store.undo();
    expect(store.getState().project?.subtitleCues).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_importCues_adds_to_existing_cues_without_touching_them', () => {
    // Arrange
    const existing = [makeCue({ trackId: 'x', text: 'old', startUs: 0, endUs: 1_000_000 })];
    const { store, sub } = open({ cues: existing });
    // Act
    store.apply(importCuesCommand(sub.id, imported(2)));
    // Assert
    expect(store.getState().project?.subtitleCues.map((c) => c.text)).toEqual(['old', 'cue 0', 'cue 1']);
  });

  it('test_importCues_onto_a_track_that_is_not_a_subtitle_track_is_rejected', () => {
    // Arrange
    const { store, text } = open();
    // Act
    const result = store.apply(importCuesCommand(text.id, imported(1)));
    // Assert
    expect(result.ok).toBe(false);
    expect(store.getState().project?.subtitleCues).toEqual([]);
  });

  it('test_importCues_a_cue_that_pushes_the_timeline_past_60_minutes_rejects_the_whole_import', () => {
    // Arrange: the second cue ends at 61 minutes
    const { store, sub } = open();
    const cues = [...imported(1), { id: 'late', trackId: '', startUs: 3_660_000_000, endUs: 3_661_000_000, text: 'late' }];
    // Act
    const result = store.apply(importCuesCommand(sub.id, cues));
    // Assert: all or nothing
    expect(result.ok).toBe(false);
    expect(store.getState().project?.subtitleCues).toEqual([]);
  });
});

describe('addCueCommand', () => {
  it('test_addCue_is_2s_long_at_the_position_and_undo_removes_it', () => {
    // Arrange
    const { store, sub } = open();
    // Act
    const result = store.apply(addCueCommand(sub.id, 1_000_000, 'Phụ đề mới'));
    // Assert
    expect(result.ok).toBe(true);
    expect(store.getState().project?.subtitleCues[0]).toMatchObject({ trackId: sub.id, startUs: 1_000_000, endUs: 3_000_000, text: 'Phụ đề mới' });
    store.undo();
    expect(store.getState().project?.subtitleCues).toEqual([]);
  });
});

describe('updateCueCommand', () => {
  it('test_updateCue_text_and_time_then_undo_restores', () => {
    // Arrange
    const cue = makeCue({ trackId: 'x', text: 'cũ', startUs: 1_000_000, endUs: 2_000_000 });
    const { store, sub } = open({ cues: [cue] });
    const before = { ...cue, trackId: sub.id };
    // Act: text and shifted times in one command
    const result = store.apply(updateCueCommand(cue.id, { text: 'mới', startUs: 5_000_000, endUs: 6_500_000 }));
    // Assert
    expect(result.ok).toBe(true);
    expect(store.getState().project?.subtitleCues[0]).toEqual({ ...before, text: 'mới', startUs: 5_000_000, endUs: 6_500_000 });
    store.undo();
    expect(store.getState().project?.subtitleCues[0]).toEqual(before);
  });

  it('test_updateCue_end_not_after_start_is_rejected_and_changes_nothing', () => {
    // Arrange
    const cue = makeCue({ trackId: 'x', startUs: 1_000_000, endUs: 2_000_000 });
    const { store } = open({ cues: [cue] });
    // Act
    const result = store.apply(updateCueCommand(cue.id, { endUs: 1_000_000 }));
    // Assert: the store's ZERO_LENGTH constraint
    expect(result.ok).toBe(false);
    expect(store.getState().project?.subtitleCues[0]?.endUs).toBe(2_000_000);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_updateCue_a_time_the_project_file_would_refuse_fails_and_changes_nothing', () => {
    // Arrange: times are integer microseconds >= 0 (ADR-003)
    const cue = makeCue({ trackId: 'x', startUs: 1_000_000, endUs: 2_000_000 });
    const { store } = open({ cues: [cue] });
    // Act + Assert
    for (const patch of [{ startUs: -1 }, { startUs: 1.5 }, { endUs: Number.NaN }, { endUs: Infinity }]) {
      expect({ patch, ok: store.apply(updateCueCommand(cue.id, patch)).ok }).toEqual({ patch, ok: false });
    }
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_updateCue_unknown_id_fails', () => {
    expect(open().store.apply(updateCueCommand('00000000-0000-4000-8000-00000000ffff', { text: 'x' })).ok).toBe(false);
  });
});

describe('deleteCueCommand', () => {
  it('test_deleteCue_then_undo_restores', () => {
    // Arrange: three cues, delete the middle one
    const cues = [makeCue({ trackId: 'x', startUs: 0, endUs: 1_000_000, text: 'a' }), makeCue({ trackId: 'x', startUs: 2_000_000, endUs: 3_000_000, text: 'b' }), makeCue({ trackId: 'x', startUs: 4_000_000, endUs: 5_000_000, text: 'c' })];
    const { store } = open({ cues });
    const before = store.getState().project?.subtitleCues;
    // Act
    const result = store.apply(deleteCueCommand(cues[1]?.id ?? ''));
    // Assert
    expect(result.ok).toBe(true);
    expect(store.getState().project?.subtitleCues.map((c) => c.text)).toEqual(['a', 'c']);
    store.undo();
    expect(store.getState().project?.subtitleCues).toEqual(before);
  });

  it('test_deleteCue_unknown_id_fails', () => {
    expect(open().store.apply(deleteCueCommand('00000000-0000-4000-8000-00000000ffff')).ok).toBe(false);
  });
});

describe('setSubtitleStyleCommand', () => {
  const style: TextStyle = { fontId: 'noto-serif', sizeRel: 0.07, color: '#FFFF00FF', background: null, align: 'left', bold: true, outlinePx: 2 };

  it('test_setSubtitleStyle_applies_to_track', () => {
    // Arrange
    const { store, sub, other } = open();
    const otherBefore = store.getState().project?.tracks.find((t) => t.id === other.id)?.subtitleStyle;
    // Act
    const result = store.apply(setSubtitleStyleCommand(sub.id, style));
    // Assert: that track has the style (a copy), the other subtitle track is untouched; undo restores
    const tracks = store.getState().project?.tracks;
    expect(result.ok).toBe(true);
    expect(tracks?.find((t) => t.id === sub.id)?.subtitleStyle).toEqual(style);
    expect(tracks?.find((t) => t.id === other.id)?.subtitleStyle).toEqual(otherBefore);
    store.undo();
    expect(store.getState().project?.tracks.find((t) => t.id === sub.id)?.subtitleStyle).toEqual(sub.subtitleStyle);
  });

  it('test_setSubtitleStyle_on_a_track_that_is_not_a_subtitle_track_or_with_a_bad_style_fails', () => {
    // Arrange
    const { store, text, sub } = open();
    // Act + Assert
    expect(store.apply(setSubtitleStyleCommand(text.id, style)).ok).toBe(false);
    expect(store.apply(setSubtitleStyleCommand(sub.id, { ...style, sizeRel: 2 })).ok).toBe(false);
    expect(store.apply(setSubtitleStyleCommand(sub.id, { ...style, color: 'blue' })).ok).toBe(false);
    expect(store.getState().canUndo).toBe(false);
  });
});
