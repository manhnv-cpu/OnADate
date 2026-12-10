// What the "Tách audio" button does: detach the selected clip's sound, select the new audio clip, or say why not (owner D1: locked track).
import { beforeEach, describe, expect, it } from 'vitest';
import { detachSelectedClipAudio } from '../../../../src/renderer/features/audio/detach-audio-actions';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

function open(over: { videoLocked?: boolean; hasAudio?: boolean } = {}) {
  const asset = makeAsset();
  asset.probe = { ...asset.probe, hasAudio: over.hasAudio ?? true };
  const v1 = makeTrack('video', { order: 0, name: 'V1', locked: over.videoLocked ?? false });
  const a1 = makeTrack('audio', { order: 1, name: 'A1' });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 1_000_000 });
  projectStore.load(makeProject({ assets: [asset], tracks: [v1, a1], clips: [clip] }), null);
  return { clip, a1 };
}

beforeEach(() => timelineUi.set({ notice: null }));

describe('detachSelectedClipAudio', () => {
  it('test_detachSelectedClipAudio_selects_new_audio_clip', () => {
    // Arrange: a refusal of an earlier audio edit is still on screen
    const { clip, a1 } = open();
    projectStore.select({ kind: 'clip', id: clip.id });
    timelineUi.set({ notice: { key: 'audio.notice.rejected' } });
    // Act
    const done = detachSelectedClipAudio();
    // Assert: the selection is the new clip on A1, the video clip is silent, the stale notice is gone, one undo step
    const s = projectStore.getState();
    const created = s.project?.clips.find((c) => c.detachedFromClipId === clip.id);
    expect(done).toBe(true);
    expect(created).toMatchObject({ trackId: a1.id, timelineStartUs: 1_000_000 });
    expect(s.selection).toEqual({ kind: 'clip', id: created?.id });
    expect(s.project?.clips.find((c) => c.id === clip.id)?.audioEnabled).toBe(false);
    expect(timelineUi.get().notice).toBeNull();
    projectStore.undo();
    expect(projectStore.getState().project?.clips).toHaveLength(1);
  });

  it('test_detachSelectedClipAudio_locked_video_track_sets_notice_project_unchanged', () => {
    // Arrange
    const { clip } = open({ videoLocked: true });
    projectStore.select({ kind: 'clip', id: clip.id });
    const before = projectStore.getState().project;
    // Act
    const done = detachSelectedClipAudio();
    // Assert
    expect(done).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'audio.notice.locked' });
    expect(projectStore.getState().project).toBe(before);
    expect(projectStore.getState().canUndo).toBe(false);
  });

  it('test_detachSelectedClipAudio_asset_without_sound_sets_rejected_notice_project_unchanged', () => {
    // Arrange
    const { clip } = open({ hasAudio: false });
    projectStore.select({ kind: 'clip', id: clip.id });
    const before = projectStore.getState().project;
    // Act
    const done = detachSelectedClipAudio();
    // Assert
    expect(done).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'audio.notice.rejected' });
    expect(projectStore.getState().project).toBe(before);
  });

  it('test_detachSelectedClipAudio_no_clip_selected_returns_false', () => {
    // Arrange: nothing selected, then a track selected
    const { a1 } = open();
    // Act + Assert
    expect(detachSelectedClipAudio()).toBe(false);
    projectStore.select({ kind: 'track', id: a1.id });
    expect(detachSelectedClipAudio()).toBe(false);
    expect(projectStore.getState().canUndo).toBe(false);
    expect(timelineUi.get().notice).toBeNull();
  });
});
