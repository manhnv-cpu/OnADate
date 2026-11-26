import { describe, expect, it } from 'vitest';
import { isEditableTarget, resolveTimelineKey } from '../../../../src/renderer/features/timeline/timeline-keymap';

const key = (k: string, o: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...o,
});

describe('timeline keymap', () => {
  it('test_keymap_cmd_z_is_undo_and_cmd_shift_z_is_redo', () => {
    expect(resolveTimelineKey(key('z', { metaKey: true }), false)).toBe('undo');
    expect(resolveTimelineKey(key('Z', { metaKey: true, shiftKey: true }), false)).toBe('redo');
  });

  it('test_keymap_s_splits_delete_and_backspace_delete', () => {
    expect(resolveTimelineKey(key('s'), false)).toBe('split');
    expect(resolveTimelineKey(key('S'), false)).toBe('split');
    expect(resolveTimelineKey(key('Delete'), false)).toBe('delete');
    expect(resolveTimelineKey(key('Backspace'), false)).toBe('delete');
  });

  it('test_keymap_ignored_when_focus_is_in_text_input', () => {
    for (const k of [key('z', { metaKey: true }), key('s'), key('Delete'), key('Backspace')]) expect(resolveTimelineKey(k, true)).toBeNull();
  });

  it('test_keymap_cmd_s_and_other_modified_keys_are_not_split', () => {
    expect(resolveTimelineKey(key('s', { metaKey: true }), false)).toBeNull(); // Save belongs to the project feature
    expect(resolveTimelineKey(key('s', { altKey: true }), false)).toBeNull();
    expect(resolveTimelineKey(key('z', { ctrlKey: true }), false)).toBeNull(); // macOS app: Cmd, not Ctrl
    expect(resolveTimelineKey(key('x'), false)).toBeNull();
  });

  it('test_keymap_is_editable_target_detects_inputs_textareas_selects_and_contenteditable', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: false })).toBe(false);
    expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('test_keymap_is_editable_target_checkbox_radio_and_button_inputs_do_not_block_shortcuts', () => {
    // Arrange: after ticking "Ripple" focus stays on the checkbox, and Delete / S must still reach the timeline
    for (const type of ['checkbox', 'radio', 'button', 'range', 'submit']) expect(isEditableTarget({ tagName: 'INPUT', type })).toBe(false);
    for (const type of ['text', 'search', 'number', 'email', 'password', 'url', undefined]) expect(isEditableTarget({ tagName: 'INPUT', type })).toBe(true);
  });
});
