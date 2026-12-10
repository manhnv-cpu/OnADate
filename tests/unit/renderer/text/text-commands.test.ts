// Edit commands of the text feature: one EditCommand = one undo step, through the real project store.
import { describe, expect, it } from 'vitest';
import { addTextOverlayCommand, updateTextOverlayCommand } from '../../../../src/renderer/features/text/text-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

function open() {
  const text = makeTrack('text', { order: 0 });
  const video = makeTrack('video', { order: 1 });
  const store = createProjectStore();
  store.load(makeProject({ tracks: [text, video] }), null);
  return { store, text, video };
}

describe('addTextOverlayCommand', () => {
  it('test_addTextOverlay_default_style_be_vietnam_pro_2s', () => {
    // Arrange
    const { store, text } = open();
    // Act
    const result = store.apply(addTextOverlayCommand(text.id, 1_000_000, 'Văn bản'));
    // Assert: 2 s long at the playhead, default font, centred, on the track
    const o = store.getState().project?.textOverlays[0];
    expect(result.ok).toBe(true);
    expect(o).toMatchObject({ trackId: text.id, timelineStartUs: 1_000_000, durationUs: 2_000_000, text: 'Văn bản', position: { x: 0.5, y: 0.5, anchor: 'center' } });
    expect(o?.style.fontId).toBe('be-vietnam-pro');
    expect(o?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(store.getState().canUndo).toBe(true);
  });

  it('test_addTextOverlay_start_lands_on_the_frame_grid_and_never_before_zero', () => {
    // Arrange: 30 fps: frame 1 starts at 33_333 us
    const { store, text } = open();
    // Act
    store.apply(addTextOverlayCommand(text.id, 33_000, 'a'));
    store.apply(addTextOverlayCommand(text.id, -5, 'b'));
    // Assert
    expect(store.getState().project?.textOverlays.map((o) => o.timelineStartUs)).toEqual([33_333, 0]);
  });

  it('test_addTextOverlay_on_a_track_that_is_not_a_text_track_is_rejected_and_changes_nothing', () => {
    // Arrange
    const { store, video } = open();
    // Act
    const result = store.apply(addTextOverlayCommand(video.id, 0, 'a'));
    // Assert: the store's own constraint (REF_MISSING) refuses it
    expect(result.ok).toBe(false);
    expect(store.getState().project?.textOverlays).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_addTextOverlay_on_a_missing_track_fails', () => {
    // Arrange + Act
    const { store } = open();
    // Assert
    expect(store.apply(addTextOverlayCommand('00000000-0000-4000-8000-00000000ffff', 0, 'a')).ok).toBe(false);
  });

  it('test_addTextOverlay_undo_removes_it', () => {
    // Arrange
    const { store, text } = open();
    store.apply(addTextOverlayCommand(text.id, 0, 'a'));
    // Act
    store.undo();
    // Assert
    expect(store.getState().project?.textOverlays).toEqual([]);
  });
});

describe('updateTextOverlayCommand', () => {
  function withText() {
    const { store, text } = open();
    const o = makeTextOverlay({ trackId: text.id, text: 'cũ' });
    store.load(makeProject({ tracks: store.getState().project?.tracks ?? [], textOverlays: [o] }), null);
    return { store, o };
  }

  it('test_updateTextOverlay_then_undo_restores', () => {
    // Arrange
    const { store, o } = withText();
    // Act: text, a style field and the position in one command = one undo step
    const result = store.apply(updateTextOverlayCommand(o.id, { text: 'mới', style: { bold: true, sizeRel: 0.1 }, position: { x: 0.25 } }));
    const after = store.getState().project?.textOverlays[0];
    // Assert: only the patched fields changed
    expect(result.ok).toBe(true);
    expect(after).toEqual({ ...o, text: 'mới', style: { ...o.style, bold: true, sizeRel: 0.1 }, position: { ...o.position, x: 0.25 } });
    store.undo();
    expect(store.getState().project?.textOverlays[0]).toEqual(o);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_updateTextOverlay_with_nothing_to_change_adds_no_undo_step', () => {
    // Arrange
    const { store, o } = withText();
    // Act
    const result = store.apply(updateTextOverlayCommand(o.id, { text: o.text, style: { bold: o.style.bold } }));
    // Assert
    expect(result.ok).toBe(true);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_updateTextOverlay_values_the_project_file_would_refuse_fail_and_change_nothing', () => {
    // Arrange: the schema wants 0 < sizeRel <= 1, outlinePx >= 0, #RRGGBBAA colours, 0..1 positions
    const { store, o } = withText();
    const bad = [{ style: { sizeRel: 0 } }, { style: { sizeRel: 1.5 } }, { style: { sizeRel: Number.NaN } }, { style: { outlinePx: -1 } }, { style: { color: 'red' } }, { style: { background: '#fff' } }, { position: { y: 2 } }, { position: { x: -0.1 } }];
    // Act + Assert
    for (const patch of bad) expect({ patch, ok: store.apply(updateTextOverlayCommand(o.id, patch)).ok }).toEqual({ patch, ok: false });
    expect(store.getState().project?.textOverlays[0]).toEqual(o);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_updateTextOverlay_background_can_be_cleared_with_null', () => {
    // Arrange
    const { store, o } = withText();
    store.apply(updateTextOverlayCommand(o.id, { style: { background: '#00000099' } }));
    // Act
    store.apply(updateTextOverlayCommand(o.id, { style: { background: null } }));
    // Assert
    expect(store.getState().project?.textOverlays[0]?.style.background).toBeNull();
  });

  it('test_updateTextOverlay_unknown_id_fails', () => {
    // Arrange + Act + Assert
    expect(withText().store.apply(updateTextOverlayCommand('00000000-0000-4000-8000-00000000ffff', { text: 'x' })).ok).toBe(false);
  });
});
