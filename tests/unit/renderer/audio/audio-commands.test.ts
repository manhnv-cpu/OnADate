// Gain and fade edit commands: one EditCommand = one undo step, through the real project store (FR-020, FR-022).
import { describe, expect, it } from 'vitest';
import { setClipFadesCommand, setClipGainCommand, setTrackGainCommand } from '../../../../src/renderer/features/audio/audio-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

/** One 4 s clip on an audio track, in a real store. */
function open() {
  const asset = makeAsset({ kind: 'audio' });
  const track = makeTrack('audio', { order: 0 });
  const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 4 * S });
  const store = createProjectStore();
  store.load(makeProject({ assets: [asset], tracks: [track], clips: [clip] }), null);
  const clipNow = () => store.getState().project?.clips[0];
  const trackNow = () => store.getState().project?.tracks[0];
  return { store, clip, track, clipNow, trackNow };
}

describe('setClipGainCommand', () => {
  it('test_setClipGain_minus6_sets_gainDb_one_undo_step', () => {
    // Arrange
    const { store, clip, clipNow } = open();
    // Act
    const result = store.apply(setClipGainCommand(clip.id, -6));
    // Assert
    expect(result.ok).toBe(true);
    expect(clipNow()?.gainDb).toBe(-6);
    store.undo();
    expect(clipNow()?.gainDb).toBe(0);
    expect(store.getState().canUndo).toBe(false); // exactly one step
  });

  it('test_setClipGain_out_of_range_clamped_to_minus60_plus12', () => {
    // Arrange
    const { store, clip, clipNow } = open();
    // Act + Assert
    store.apply(setClipGainCommand(clip.id, -90));
    expect(clipNow()?.gainDb).toBe(-60);
    store.apply(setClipGainCommand(clip.id, 40));
    expect(clipNow()?.gainDb).toBe(12);
  });

  it('test_setClipGain_nan_or_missing_clip_fails_and_project_unchanged', () => {
    // Arrange
    const { store, clip } = open();
    const before = store.getState().project;
    // Act
    const nan = store.apply(setClipGainCommand(clip.id, Number.NaN));
    const missing = store.apply(setClipGainCommand('00000000-0000-4000-8000-00000000ffff', -3));
    // Assert
    expect([nan.ok, missing.ok]).toEqual([false, false]);
    expect(store.getState().project).toBe(before);
    expect(store.getState().canUndo).toBe(false);
  });
});

describe('setTrackGainCommand', () => {
  it('test_setTrackGain_plus3_sets_track_gainDb', () => {
    // Arrange
    const { store, track, trackNow } = open();
    // Act
    const result = store.apply(setTrackGainCommand(track.id, 3));
    // Assert
    expect(result.ok).toBe(true);
    expect(trackNow()?.gainDb).toBe(3);
  });

  it('test_setTrackGain_out_of_range_clamped_and_missing_track_fails', () => {
    // Arrange
    const { store, track, trackNow } = open();
    // Act
    store.apply(setTrackGainCommand(track.id, 99));
    const missing = store.apply(setTrackGainCommand('00000000-0000-4000-8000-00000000ffff', 0));
    // Assert
    expect(trackNow()?.gainDb).toBe(12);
    expect(missing.ok).toBe(false);
  });
});

describe('setClipFadesCommand', () => {
  it('test_setClipFades_both_fades_set_in_one_undo_step', () => {
    // Arrange
    const { store, clip, clipNow } = open();
    // Act
    const result = store.apply(setClipFadesCommand(clip.id, { fadeInUs: 1 * S, fadeOutUs: 2 * S }));
    // Assert
    expect(result.ok).toBe(true);
    expect([clipNow()?.fadeInUs, clipNow()?.fadeOutUs]).toEqual([1 * S, 2 * S]);
    store.undo();
    expect([clipNow()?.fadeInUs, clipNow()?.fadeOutUs]).toEqual([0, 0]);
  });

  it('test_setClipFades_only_the_given_field_changes', () => {
    // Arrange
    const { store, clip, clipNow } = open();
    store.apply(setClipFadesCommand(clip.id, { fadeInUs: 1 * S }));
    // Act
    store.apply(setClipFadesCommand(clip.id, { fadeOutUs: 500_000 }));
    // Assert
    expect([clipNow()?.fadeInUs, clipNow()?.fadeOutUs]).toEqual([1 * S, 500_000]);
  });

  it('test_setClipFades_sum_exceeds_duration_rejected_validation_error', () => {
    // Arrange: 4 s clip, 3 s + 2 s
    const { store, clip, clipNow } = open();
    // Act
    const result = store.apply(setClipFadesCommand(clip.id, { fadeInUs: 3 * S, fadeOutUs: 2 * S }));
    // Assert
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('VALIDATION_ERROR');
    expect(!result.ok && JSON.stringify(result.error.details)).toContain('FADE_TOO_LONG');
    expect([clipNow()?.fadeInUs, clipNow()?.fadeOutUs]).toEqual([0, 0]);
  });

  it('test_setClipFades_exactly_the_clip_length_is_accepted', () => {
    // Arrange + Act
    const { store, clip, clipNow } = open();
    const result = store.apply(setClipFadesCommand(clip.id, { fadeInUs: 2 * S, fadeOutUs: 2 * S }));
    // Assert
    expect(result.ok).toBe(true);
    expect(clipNow()?.fadeOutUs).toBe(2 * S);
  });

  it('test_setClipFades_negative_throws_project_unchanged', () => {
    // Arrange
    const { store, clip } = open();
    const before = store.getState().project;
    // Act: the command refuses before touching the draft, the store reports it as INTERNAL
    const negative = store.apply(setClipFadesCommand(clip.id, { fadeInUs: -1 }));
    const fractional = store.apply(setClipFadesCommand(clip.id, { fadeOutUs: 0.5 }));
    // Assert
    expect([negative.ok, fractional.ok]).toEqual([false, false]);
    expect(!negative.ok && negative.error.code).toBe('INTERNAL');
    expect(store.getState().project).toBe(before);
    expect(!negative.ok && JSON.stringify(negative.error.details)).toContain('fadeInUs');
  });

  it('test_setClipFades_missing_clip_fails', () => {
    // Arrange
    const { store } = open();
    // Act
    const result = store.apply(setClipFadesCommand('00000000-0000-4000-8000-00000000ffff', { fadeInUs: S }));
    // Assert
    expect(result.ok).toBe(false);
  });
});
