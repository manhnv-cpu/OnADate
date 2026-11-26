import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addTrack,
  commitMove,
  commitTrim,
  deleteSelected,
  dropAsset,
  setTrackFlag,
  splitSelectedAtPlayhead,
} from '../../../../src/renderer/features/timeline/timeline-actions';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { playbackStore } from '../../../../src/renderer/state/playback-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeFixture } from './timeline-fixtures';

let fx: ReturnType<typeof makeFixture>;
const project = () => projectStore.getState().project!;
const clipsOn = (trackId: string) => project().clips.filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs);

beforeEach(() => {
  fx = makeFixture();
  projectStore.load(fx.project, null);
  playbackStore.seek(0);
  timelineUi.set({ pxPerSecond: 50, snapEnabled: true, rippleEnabled: false, notice: null });
});
afterEach(() => projectStore.close());

describe('timeline actions', () => {
  it('test_actions_split_selected_at_playhead_cuts_clip_at_frame', () => {
    // Arrange: playhead between frames inside B
    projectStore.select({ kind: 'clip', id: fx.clipB.id });
    playbackStore.seek(6_000_010);
    // Act
    splitSelectedAtPlayhead();
    // Assert
    const clips = clipsOn(fx.v1.id);
    expect(clips).toHaveLength(4);
    expect(clips[2]?.timelineStartUs).toBe(6_000_000);
    expect(clips[1]?.sourceOutUs).toBe(clips[2]?.sourceInUs);
    expect(timelineUi.get().notice).toBeNull();
  });

  it('test_actions_split_playhead_outside_selected_clip_sets_notice_no_edit', () => {
    projectStore.select({ kind: 'clip', id: fx.clipB.id });
    playbackStore.seek(9_000_000);
    splitSelectedAtPlayhead();
    expect(project().clips).toHaveLength(3);
    expect(projectStore.getState().canUndo).toBe(false);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.splitOutside');
  });

  it('test_actions_split_without_selection_sets_notice', () => {
    splitSelectedAtPlayhead();
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.nothingSelected');
  });

  it('test_actions_split_on_locked_track_blocked', () => {
    projectStore.apply({ label: 'lock', run: (d) => void (d.tracks[0]!.locked = true) });
    projectStore.select({ kind: 'clip', id: fx.clipB.id });
    playbackStore.seek(6_000_000);
    splitSelectedAtPlayhead();
    expect(project().clips).toHaveLength(3);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.locked');
  });

  it('test_actions_delete_selected_uses_ripple_flag', () => {
    projectStore.select({ kind: 'clip', id: fx.clipB.id });
    timelineUi.set({ rippleEnabled: true });
    deleteSelected();
    expect(clipsOn(fx.v1.id).map((c) => c.timelineStartUs)).toEqual([0, 4_000_000]);
    expect(projectStore.getState().selection).toBeNull();
  });

  it('test_actions_delete_selected_without_ripple_keeps_gap', () => {
    projectStore.select({ kind: 'clip', id: fx.clipB.id });
    deleteSelected();
    expect(clipsOn(fx.v1.id).map((c) => c.timelineStartUs)).toEqual([0, 8_000_000]);
  });

  it('test_actions_delete_text_overlay_and_cue_selection', () => {
    projectStore.select({ kind: 'textOverlay', id: fx.overlay.id });
    deleteSelected();
    projectStore.select({ kind: 'subtitleCue', id: fx.cue.id });
    deleteSelected();
    expect([project().textOverlays.length, project().subtitleCues.length]).toEqual([0, 0]);
  });

  it('test_actions_commit_move_overlap_sets_localized_reject_notice_and_keeps_state', () => {
    const before = projectStore.getState();
    const ok = commitMove({ kind: 'clip', id: fx.clipB.id }, fx.v1.id, 3_000_000);
    expect(ok).toBe(false);
    expect(projectStore.getState()).toBe(before);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.rejected.CLIP_OVERLAP');
  });

  it('test_actions_commit_move_success_returns_true_and_clears_notice', () => {
    timelineUi.set({ notice: { key: 'timeline.notice.locked' } });
    expect(commitMove({ kind: 'clip', id: fx.clipC.id }, fx.v1.id, 20_000_000)).toBe(true);
    expect(clipsOn(fx.v1.id)[2]?.timelineStartUs).toBe(20_000_000);
    expect(timelineUi.get().notice).toBeNull();
  });

  it('test_actions_commit_trim_updates_clip', () => {
    expect(commitTrim({ kind: 'clip', id: fx.clipB.id }, 'end', 7_000_000)).toBe(true);
    expect(clipsOn(fx.v1.id)[1]?.sourceOutUs).toBe(3_000_000);
  });

  it('test_actions_drop_video_asset_on_video_track_places_snapped_clip', () => {
    // Arrange: drop 2 px (40 000 us) after A's end on empty V2 with snap on
    const ok = dropAsset(fx.asset.id, fx.v2.id, 4_040_000, 50 / 1_000_000);
    expect(ok).toBe(true);
    const placed = clipsOn(fx.v2.id)[0];
    expect(placed?.timelineStartUs).toBe(4_000_000); // stuck to A's end / B's start, 40 000 us = 2 px away
    expect(placed?.sourceOutUs).toBe(10_000_000);
  });

  it('test_actions_drop_without_snap_is_frame_aligned', () => {
    timelineUi.set({ snapEnabled: false });
    dropAsset(fx.asset.id, fx.v2.id, 4_040_000, 50 / 1_000_000);
    expect(clipsOn(fx.v2.id)[0]?.timelineStartUs).toBe(4_033_333);
  });

  it('test_actions_drop_audio_asset_on_video_track_sets_wrongTrack_notice', () => {
    expect(dropAsset(fx.audioAsset.id, fx.v2.id, 0, 50 / 1_000_000)).toBe(false);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.wrongTrack');
    expect(project().clips).toHaveLength(3);
  });

  it('test_actions_drop_unknown_asset_or_locked_track_is_refused', () => {
    expect(dropAsset('nope', fx.v2.id, 0, 1e-5)).toBe(false);
    projectStore.apply({ label: 'lock', run: (d) => void (d.tracks.find((t) => t.id === fx.v2.id)!.locked = true) });
    expect(dropAsset(fx.asset.id, fx.v2.id, 0, 1e-5)).toBe(false);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.locked');
  });

  it('test_actions_add_track_and_set_flag_go_through_store', () => {
    addTrack('text');
    expect(project().tracks.at(-1)).toMatchObject({ kind: 'text', name: 'T2' });
    setTrackFlag(fx.v1.id, { muted: true });
    expect(project().tracks[0]?.muted).toBe(true);
    expect(projectStore.getState().canUndo).toBe(true);
  });
});
