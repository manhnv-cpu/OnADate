// What the audio inspector does to the project: one store command per edit, a short notice when the store refuses it.
import { beforeEach, describe, expect, it } from 'vitest';
import { applyAudioEdit, audioSectionApplies } from '../../../../src/renderer/features/audio/audio-actions';
import { setClipFadesCommand, setClipGainCommand } from '../../../../src/renderer/features/audio/audio-commands';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import type { ProjectV1 } from '@shared/project/project-types';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

function open() {
  const asset = makeAsset({ kind: 'audio' });
  const track = makeTrack('audio', { order: 0 });
  const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 4 * S });
  projectStore.load(makeProject({ assets: [asset], tracks: [track], clips: [clip] }), null);
  return clip;
}

beforeEach(() => timelineUi.set({ notice: null }));

describe('applyAudioEdit', () => {
  it('test_applyAudioEdit_rejected_sets_notice_audio_notice_rejected', () => {
    // Arrange: a command that throws (a negative fade), so the store refuses it
    const clip = open();
    // Act
    const applied = applyAudioEdit(setClipFadesCommand(clip.id, { fadeInUs: -1 }));
    // Assert
    expect(applied).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'audio.notice.rejected' });
    expect(projectStore.getState().canUndo).toBe(false);
  });

  it('test_applyAudioEdit_fade_longer_than_clip_sets_notice_audio_notice_fadeTooLong', () => {
    // Arrange: 4 s clip, 3 s + 2 s of fade
    const clip = open();
    // Act
    const applied = applyAudioEdit(setClipFadesCommand(clip.id, { fadeInUs: 3 * S, fadeOutUs: 2 * S }));
    // Assert
    expect(applied).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'audio.notice.fadeTooLong' });
  });

  it('test_applyAudioEdit_ok_clears_notice', () => {
    // Arrange: an earlier refusal is on screen
    const clip = open();
    timelineUi.set({ notice: { key: 'audio.notice.rejected' } });
    // Act
    const applied = applyAudioEdit(setClipGainCommand(clip.id, -6));
    // Assert
    expect(applied).toBe(true);
    expect(timelineUi.get().notice).toBeNull();
    expect(projectStore.getState().project?.clips[0]?.gainDb).toBe(-6);
  });

  it('test_applyAudioEdit_ok_keeps_a_notice_of_another_feature', () => {
    // Arrange
    const clip = open();
    timelineUi.set({ notice: { key: 'timeline.notice.locked' } });
    // Act
    applyAudioEdit(setClipGainCommand(clip.id, -6));
    // Assert
    expect(timelineUi.get().notice).toEqual({ key: 'timeline.notice.locked' });
  });
});

describe('audioSectionApplies', () => {
  const video = (over: { audio: boolean; hasAudio: boolean }): { p: ProjectV1; clipId: string } => {
    const asset = makeAsset();
    asset.probe = { ...asset.probe, hasAudio: over.hasAudio };
    const track = makeTrack('video', { order: 0 });
    const clip = makeClip({ trackId: track.id, assetId: asset.id, audioEnabled: over.audio });
    return { p: makeProject({ assets: [asset], tracks: [track], clips: [clip] }), clipId: clip.id };
  };

  it('test_audioSectionApplies_clip_on_an_audio_track_is_shown', () => {
    // Arrange
    const asset = makeAsset({ kind: 'audio' });
    const track = makeTrack('audio');
    const clip = makeClip({ trackId: track.id, assetId: asset.id });
    const p = makeProject({ assets: [asset], tracks: [track], clips: [clip] });
    // Act + Assert
    expect(audioSectionApplies({ kind: 'clip', id: clip.id }, p)).toBe(true);
  });

  it('test_audioSectionApplies_video_clip_with_sound_is_shown_without_sound_or_with_audio_off_it_is_not', () => {
    // Arrange
    const loud = video({ audio: true, hasAudio: true });
    const silent = video({ audio: true, hasAudio: false });
    const off = video({ audio: false, hasAudio: true });
    // Act + Assert
    expect(audioSectionApplies({ kind: 'clip', id: loud.clipId }, loud.p)).toBe(true);
    expect(audioSectionApplies({ kind: 'clip', id: silent.clipId }, silent.p)).toBe(false);
    expect(audioSectionApplies({ kind: 'clip', id: off.clipId }, off.p)).toBe(false);
  });

  it('test_audioSectionApplies_other_selections_and_unknown_ids_are_not_shown', () => {
    // Arrange
    const { p, clipId } = video({ audio: true, hasAudio: true });
    // Act + Assert
    expect(audioSectionApplies({ kind: 'textOverlay', id: clipId }, p)).toBe(false);
    expect(audioSectionApplies({ kind: 'clip', id: '00000000-0000-4000-8000-00000000ffff' }, p)).toBe(false);
  });
});
