// "Tách audio": which audio track receives the new clip (owner decision 2026-12-07, fix round 1). A locked track and a muted track are both
// skipped, so the detached sound is never put where it cannot be heard or edited; if nothing is eligible a new audio track is created
// in the same undo step. The skipped track is never touched.
import { describe, expect, it } from 'vitest';
import { detachAudioCommand } from '../../../../src/renderer/features/audio/detach-audio-command';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import type { Clip, Track } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

/** A 3 s video clip at 2 s on V1 (asset with sound) and the audio tracks given, in a real store. */
function open(audioTracks: Track[], extraClips: (assetId: string) => Clip[] = () => []) {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 2 * S, sourceInUs: 1 * S, sourceOutUs: 4 * S });
  const project = makeProject({ assets: [asset], tracks: [v1, ...audioTracks], clips: [clip, ...extraClips(asset.id)] });
  const store = createProjectStore();
  store.load(project, null);
  const project0 = store.getState().project;
  const created = (): Clip | undefined => store.getState().project?.clips.find((c) => c.detachedFromClipId === clip.id);
  return { store, clip, project0, created };
}

describe('detachAudioCommand target track: muted tracks', () => {
  it('test_detachAudio_muted_audio_track_skipped_next_unmuted_free_track_receives_the_clip', () => {
    // Arrange: A1 is muted (and free over the range), A2 is free and audible
    const [a1, a2] = [makeTrack('audio', { order: 1, name: 'A1', muted: true }), makeTrack('audio', { order: 2, name: 'A2' })];
    const { store, clip, created } = open([a1, a2]);
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: A2 took the clip, no track was added, A1 is untouched and empty
    const p = store.getState().project;
    expect(result.ok).toBe(true);
    expect(created()?.trackId).toBe(a2.id);
    expect(p?.tracks).toHaveLength(3);
    expect(p?.clips.filter((c) => c.trackId === a1.id)).toEqual([]);
    expect(p?.tracks.find((t) => t.id === a1.id)).toEqual(a1);
  });

  it('test_detachAudio_only_audio_track_muted_creates_a_new_track_in_the_same_undo_step', () => {
    // Arrange: the only audio track is muted
    const a1 = makeTrack('audio', { order: 1, name: 'A1', muted: true });
    const { store, clip, project0, created } = open([a1]);
    // Act
    const result = store.apply(detachAudioCommand(clip.id));
    // Assert: a new audible track "A2" took the clip; the muted track stays empty and unchanged
    const p = store.getState().project;
    const added = p?.tracks.find((t) => t.id === created()?.trackId);
    expect(result.ok).toBe(true);
    expect(added).toMatchObject({ kind: 'audio', name: 'A2', muted: false, locked: false });
    expect(p?.clips.filter((c) => c.trackId === a1.id)).toEqual([]);
    expect(p?.tracks.find((t) => t.id === a1.id)).toEqual(a1);
    // Act: one undo
    store.undo();
    // Assert: track and clip are both gone
    expect(store.getState().project).toEqual(project0);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_detachAudio_locked_and_muted_and_busy_tracks_all_skipped_first_eligible_by_order_wins', () => {
    // Arrange: by `order`: locked < muted < busy (overlapping clip) < eligible; array order is shuffled
    const [locked, muted, busy, eligible] = [
      makeTrack('audio', { order: 1, locked: true }),
      makeTrack('audio', { order: 2, muted: true }),
      makeTrack('audio', { order: 3 }),
      makeTrack('audio', { order: 4 }),
    ];
    const { store, clip, created } = open([eligible, busy, muted, locked], (assetId) => [
      makeClip({ trackId: busy.id, assetId, timelineStartUs: 3 * S, sourceInUs: 0, sourceOutUs: 1 * S }),
    ]);
    // Act
    store.apply(detachAudioCommand(clip.id));
    // Assert
    expect(created()?.trackId).toBe(eligible.id);
    expect(store.getState().project?.tracks).toHaveLength(5);
  });
});
