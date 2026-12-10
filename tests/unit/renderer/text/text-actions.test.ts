// What the "Thêm chữ" button and the text inspector do to the project (FR-014, FR-015), through the real stores.
import { beforeEach, describe, expect, it } from 'vitest';
import { addTextAtPlayhead, patchTextOverlay, targetTextTrack } from '../../../../src/renderer/features/text/text-actions';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { playbackStore } from '../../../../src/renderer/state/playback-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

beforeEach(() => {
  timelineUi.set({ notice: null });
  playbackStore.seek(0);
});

describe('targetTextTrack', () => {
  it('test_targetTextTrack_selected_track_then_track_of_selected_text_then_first_by_order', () => {
    // Arrange
    const low = makeTrack('text', { order: 0 });
    const high = makeTrack('text', { order: 3 });
    const text = makeTextOverlay({ trackId: high.id });
    const p = makeProject({ tracks: [high, low, makeTrack('subtitle', { order: 1 })], textOverlays: [text] });
    // Act + Assert
    expect(targetTextTrack(p, { kind: 'track', id: high.id })?.id).toBe(high.id);
    expect(targetTextTrack(p, { kind: 'textOverlay', id: text.id })?.id).toBe(high.id);
    expect(targetTextTrack(p, null)?.id).toBe(low.id);
    expect(targetTextTrack(p, { kind: 'track', id: p.tracks[2]?.id ?? '' })?.id).toBe(low.id); // a subtitle track is not a text track
    expect(targetTextTrack(makeProject({ tracks: [makeTrack('video', { order: 0 })] }), null)).toBeUndefined();
  });
});

describe('addTextAtPlayhead', () => {
  it('test_addTextAtPlayhead_adds_a_two_second_text_at_the_playhead_and_selects_it', () => {
    // Arrange
    const track = makeTrack('text', { order: 0 });
    projectStore.load(makeProject({ tracks: [track] }), null);
    playbackStore.seek(3_000_000);
    // Act
    const added = addTextAtPlayhead('Văn bản');
    // Assert
    const o = projectStore.getState().project?.textOverlays[0];
    expect(added).toBe(true);
    expect(o).toMatchObject({ trackId: track.id, timelineStartUs: 3_000_000, durationUs: 2_000_000, text: 'Văn bản' });
    expect(projectStore.getState().selection).toEqual({ kind: 'textOverlay', id: o?.id });
  });

  it('test_addTextAtPlayhead_with_no_text_track_says_so', () => {
    // Arrange
    projectStore.load(makeProject({ tracks: [makeTrack('video', { order: 0 })] }), null);
    // Act
    const added = addTextAtPlayhead('x');
    // Assert
    expect(added).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'text.notice.noTrack' });
    expect(projectStore.getState().project?.textOverlays).toEqual([]);
  });

  it('test_addTextAtPlayhead_on_a_locked_track_says_so_and_adds_nothing', () => {
    // Arrange
    projectStore.load(makeProject({ tracks: [makeTrack('text', { order: 0, locked: true })] }), null);
    // Act
    const added = addTextAtPlayhead('x');
    // Assert
    expect(added).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'text.notice.locked' });
    expect(projectStore.getState().project?.textOverlays).toEqual([]);
  });
});

describe('patchTextOverlay', () => {
  it('test_patchTextOverlay_applies_the_patch_and_a_refused_one_shows_a_notice', () => {
    // Arrange
    const track = makeTrack('text', { order: 0 });
    const o = makeTextOverlay({ trackId: track.id, text: 'cũ' });
    projectStore.load(makeProject({ tracks: [track], textOverlays: [o] }), null);
    // Act
    const ok = patchTextOverlay(o.id, { text: 'mới', style: { bold: true } });
    const refused = patchTextOverlay(o.id, { style: { sizeRel: 5 } });
    // Assert
    expect(ok).toBe(true);
    expect(projectStore.getState().project?.textOverlays[0]).toMatchObject({ text: 'mới', style: { bold: true } });
    expect(refused).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'text.notice.rejected' });
    expect(projectStore.getState().project?.textOverlays[0]?.style.sizeRel).toBe(o.style.sizeRel);
  });
});
