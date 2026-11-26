// Pure rules of the transport bar: timecode text, frame stepping, and which key does what (macOS only).
import { describe, expect, it } from 'vitest';
import { formatTimecode, resolveTransportKey, stepFrameUs } from '../../../../src/renderer/features/preview/transport-model';

const key = (k: string, over: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over });

describe('transportModel', () => {
  it('test_transportModel_formatTimecode_shows_minutes_seconds_and_frames', () => {
    // Arrange + Act + Assert: 1 min 5 s and 15 frames at 30 fps
    expect(formatTimecode(65_500_000, 30)).toBe('01:05:15');
    expect(formatTimecode(0, 30)).toBe('00:00:00');
    expect(formatTimecode(1_000_000, 60)).toBe('00:01:00');
  });

  it('test_transportModel_stepFrameUs_moves_one_frame_on_the_grid_and_clamps', () => {
    // Arrange: 30 fps, timeline 1 s long
    // Act + Assert
    expect(stepFrameUs(0, 1, 30, 1_000_000)).toBe(33_333);
    expect(stepFrameUs(33_333, 1, 30, 1_000_000)).toBe(66_667);
    expect(stepFrameUs(66_667, -1, 30, 1_000_000)).toBe(33_333);
    expect(stepFrameUs(0, -1, 30, 1_000_000)).toBe(0);
    expect(stepFrameUs(990_000, 1, 30, 1_000_000)).toBe(1_000_000);
  });

  it('test_transportModel_stepFrameUs_from_an_off_grid_playhead_snaps_first', () => {
    // Arrange: after a pause the playhead can sit between frames (50 000 us is frame 1.5 -> frame 2 at 66 667)
    // Act + Assert
    expect(stepFrameUs(40_000, 1, 30, 1_000_000)).toBe(66_667);
    expect(stepFrameUs(40_000, -1, 30, 1_000_000)).toBe(0);
  });

  it('test_transportModel_resolveTransportKey_maps_space_and_arrows', () => {
    // Arrange + Act + Assert
    expect(resolveTransportKey(key(' '), { editing: false, onButton: false, onRange: false })).toBe('toggle');
    expect(resolveTransportKey(key('ArrowLeft'), { editing: false, onButton: false, onRange: false })).toBe('stepBack');
    expect(resolveTransportKey(key('ArrowRight'), { editing: false, onButton: false, onRange: false })).toBe('stepForward');
  });

  it('test_transportModel_resolveTransportKey_ignores_typing_modifiers_and_native_controls', () => {
    // Arrange + Act + Assert: a text field keeps its keys, Cmd/Ctrl/Alt/Shift combos are not ours, a focused button
    // activates itself on Space, a focused range input steps itself with the arrows
    expect(resolveTransportKey(key(' '), { editing: true, onButton: false, onRange: false })).toBeNull();
    expect(resolveTransportKey(key(' ', { metaKey: true }), { editing: false, onButton: false, onRange: false })).toBeNull();
    expect(resolveTransportKey(key('ArrowLeft', { shiftKey: true }), { editing: false, onButton: false, onRange: false })).toBeNull();
    expect(resolveTransportKey(key(' '), { editing: false, onButton: true, onRange: false })).toBeNull();
    expect(resolveTransportKey(key('ArrowRight'), { editing: false, onButton: false, onRange: true })).toBeNull();
    expect(resolveTransportKey(key('a'), { editing: false, onButton: false, onRange: false })).toBeNull();
  });
});
