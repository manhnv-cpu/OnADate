// "Tách audio" as one EditCommand (FR-021, D6, owner D1): a linked audio clip on a free, unlocked audio track and the video clip's own
// sound switched off, all in one undo step, through the real project store. A refusal leaves the project exactly as it was.
import { describe, expect, it } from 'vitest';
import { canDetachAudio, detachAudioCommand } from '../../../../src/renderer/features/audio/detach-audio-command';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import type { Clip, MediaAsset, Track } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

interface Over {
  videoTrack?: Partial<Track>;
  audioTracks?: Track[];
  clip?: Partial<Clip>;
  asset?: Partial<MediaAsset['probe']>;
  extraClips?: (assetId: string) => Clip[];
}

/** A 3 s video clip at 2 s on V1 (source 1..4 s of a 10 s asset with sound), a real store, and the audio tracks given (default: one free A1). */
function open(o: Over = {}) {
  const asset = makeAsset();
  asset.probe = { ...asset.probe, ...o.asset };
  const v1 = makeTrack('video', { order: 0, name: 'V1', ...o.videoTrack });
  const audioTracks = o.audioTracks ?? [makeTrack('audio', { order: 1, name: 'A1' })];
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 2 * S, sourceInUs: 1 * S, sourceOutUs: 4 * S, ...o.clip });
  const project = makeProject({ assets: [asset], tracks: [v1, ...audioTracks], clips: [clip, ...(o.extraClips?.(asset.id) ?? [])] });
  const store = createProjectStore();
  store.load(project, null);
  const project0 = store.getState().project;
  const created = (): Clip | undefined => store.getState().project?.clips.find((c) => c.detachedFromClipId === clip.id);
  return { store, clip, v1, audioTracks, asset, project, project0, created };
}

describe('detachAudioCommand', () => {
  it('test_detachAudio_creates_audio_clip_same_start_and_source_range_and_disables_video_audio', () => {
    // Arrange
    const { store, clip, audioTracks, asset, project, created } = open();
    // Act
    const canBefore = canDetachAudio(project, clip.id);
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: allowed before; same start, same source range, same asset, on A1; the video clip is silent and otherwise untouched
    const p = store.getState().project;
    expect(canBefore).toBe(true);
    expect(result.ok).toBe(true);
    expect(p?.clips).toHaveLength(2);
    expect(created()).toMatchObject({ trackId: audioTracks[0]?.id, assetId: asset.id, timelineStartUs: 2 * S, sourceInUs: 1 * S, sourceOutUs: 4 * S, audioEnabled: true, detachedFromClipId: clip.id, effects: [] });
    expect(created()?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created()?.id).not.toBe(clip.id);
    expect(p?.clips.find((c) => c.id === clip.id)).toEqual({ ...clip, audioEnabled: false });
  });

  it('test_detachAudio_copies_gain_and_fades_sets_detachedFromClipId', () => {
    // Arrange
    const { store, clip, created } = open({ clip: { gainDb: -6, fadeInUs: 500_000, fadeOutUs: 1 * S } });
    // Act
    store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(created()).toMatchObject({ gainDb: -6, fadeInUs: 500_000, fadeOutUs: 1 * S, detachedFromClipId: clip.id });
  });

  it('test_detachAudio_picks_first_free_unlocked_audio_track_by_order', () => {
    // Arrange: array order is not `order`; by `order`: locked (free range) < busy (overlapping clip) < free < free
    const [locked, busy, first, last] = [makeTrack('audio', { order: 1, locked: true }), makeTrack('audio', { order: 2 }), makeTrack('audio', { order: 3 }), makeTrack('audio', { order: 4 })];
    const { store, clip, created } = open({
      audioTracks: [last, first, busy, locked],
      extraClips: (assetId) => [makeClip({ trackId: busy.id, assetId, timelineStartUs: 3 * S, sourceInUs: 0, sourceOutUs: 1 * S })],
    });
    // Act
    store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(created()?.trackId).toBe(first.id);
    expect(store.getState().project?.tracks).toHaveLength(5);
  });

  it('test_detachAudio_adjacent_clip_on_audio_track_is_not_an_overlap', () => {
    // Arrange: one clip ends exactly where the detached range starts (2 s), another starts exactly where it ends (5 s)
    const a1 = makeTrack('audio', { order: 1, name: 'A1' });
    const { store, clip, created } = open({
      audioTracks: [a1],
      extraClips: (assetId) => [
        makeClip({ trackId: a1.id, assetId, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2 * S }),
        makeClip({ trackId: a1.id, assetId, timelineStartUs: 5 * S, sourceInUs: 0, sourceOutUs: 1 * S }),
      ],
    });
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: still A1, no new track
    expect(result.ok).toBe(true);
    expect(created()?.trackId).toBe(a1.id);
    expect(store.getState().project?.tracks).toHaveLength(2);
  });

  it('test_detachAudio_no_free_audio_track_creates_one_in_same_undo_step', () => {
    // Arrange: the only audio track has a clip over the whole range
    const a1 = makeTrack('audio', { order: 1, name: 'A1' });
    const { store, clip, project0, created } = open({
      audioTracks: [a1],
      extraClips: (assetId) => [makeClip({ trackId: a1.id, assetId, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 6 * S })],
    });
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: a new audio track "A2" on top, the clip is on it
    const p = store.getState().project;
    const added = p?.tracks.find((t) => t.id === created()?.trackId);
    expect(result.ok).toBe(true);
    expect(added).toMatchObject({ kind: 'audio', name: 'A2', order: 2, locked: false, muted: false });
    expect(p?.tracks).toHaveLength(3);
    // Act: one undo
    store.undo();
    // Assert: track and clip are both gone, project as before
    expect(store.getState().project).toEqual(project0);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_detachAudio_locked_audio_track_never_receives_the_clip_and_stays_as_it_was', () => {
    // Arrange: the only audio track is locked (and free over the range)
    const a1 = makeTrack('audio', { order: 1, name: 'A1', locked: true });
    const { store, clip, created } = open({ audioTracks: [a1] });
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: a new track took the clip; the locked track has no clip and is unchanged
    const p = store.getState().project;
    expect(result.ok).toBe(true);
    expect(created()?.trackId).not.toBe(a1.id);
    expect(p?.clips.filter((c) => c.trackId === a1.id)).toEqual([]);
    expect(p?.tracks.find((t) => t.id === a1.id)).toEqual(a1);
  });

  it('test_detachAudio_locked_video_track_rejected_project_unchanged', () => {
    // Arrange: owner D1, the source track is locked
    const { store, clip, project0 } = open({ videoTrack: { locked: true } });
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(result.ok).toBe(false);
    expect(store.getState().project).toBe(project0);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_detachAudio_asset_without_audio_rejected_project_unchanged', () => {
    // Arrange
    const { store, clip, project0 } = open({ asset: { hasAudio: false } });
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(result.ok).toBe(false);
    expect(store.getState().project).toBe(project0);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_detachAudio_already_detached_rejected_project_unchanged', () => {
    // Arrange: detach once
    const { store, clip } = open();
    store.apply(detachAudioCommand(clip.id));
    const afterFirst = store.getState().project;
    // Act: again, the video clip is silent now
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(result.ok).toBe(false);
    expect(store.getState().project).toBe(afterFirst);
  });

  it('test_detachAudio_clip_on_audio_track_or_unknown_clip_rejected_project_unchanged', () => {
    // Arrange: a clip that already sits on an audio track
    const a1 = makeTrack('audio', { order: 1 });
    const { store, project0 } = open({ audioTracks: [a1], extraClips: (assetId) => [makeClip({ trackId: a1.id, assetId, timelineStartUs: 20 * S })] });
    const onAudio = store.getState().project?.clips.find((c) => c.trackId === a1.id);
    // Act
    const results = [onAudio?.id ?? '', '00000000-0000-4000-8000-00000000ffff'].map((id) => store.apply(detachAudioCommand(id)).ok);
    // Assert
    expect(results).toEqual([false, false]);
    expect(store.getState().project).toBe(project0);
  });
});

describe('canDetachAudio', () => {
  it('test_canDetachAudio_false_for_audio_track_clip_and_locked_video_track', () => {
    // Arrange
    const a1 = makeTrack('audio', { order: 1 });
    const base = open({ audioTracks: [a1], extraClips: (assetId) => [makeClip({ trackId: a1.id, assetId, timelineStartUs: 20 * S })] });
    const audioClip = base.project.clips.find((c) => c.trackId === a1.id);
    const lockedTrack = open({ videoTrack: { locked: true } });
    // Act + Assert
    expect(canDetachAudio(base.project, audioClip?.id ?? '')).toBe(false);
    expect(canDetachAudio(lockedTrack.project, lockedTrack.clip.id)).toBe(false);
  });

  it('test_canDetachAudio_false_without_sound_audio_off_or_unknown_clip', () => {
    // Arrange
    const silentFile = open({ asset: { hasAudio: false } });
    const soundOff = open({ clip: { audioEnabled: false } });
    // Act + Assert
    expect(canDetachAudio(silentFile.project, silentFile.clip.id)).toBe(false);
    expect(canDetachAudio(soundOff.project, soundOff.clip.id)).toBe(false);
    expect(canDetachAudio(soundOff.project, '00000000-0000-4000-8000-00000000ffff')).toBe(false);
  });
});
