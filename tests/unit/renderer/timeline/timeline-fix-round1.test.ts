// Fix round 1 (review 261115-p05): M1 split minimum, M2 locked destination, M3 split fade-out, M4 bin drop length.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { splitClipCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { commitMove, dropAsset, splitSelectedAtPlayhead } from '../../../../src/renderer/features/timeline/timeline-actions';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { playbackStore } from '../../../../src/renderer/state/playback-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { checkProjectConstraints } from '../../../../src/shared/project/project-constraints';
import { makeAsset, makeClip } from '../../../support/project-builder';
import { clipsOf, loadedStore, makeFixture } from './timeline-fixtures';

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

describe('M1 split keeps at least one frame on both halves', () => {
  // Clip at 33 334 (+1 us off the grid), 100 000 us long: end 133 334; the playhead sits on frame 4 = 133 333.
  const offGridEnd = () => {
    const clip = makeClip({ trackId: fx.v2.id, assetId: fx.asset.id, timelineStartUs: 33_334, sourceInUs: 0, sourceOutUs: 100_000 });
    projectStore.load({ ...fx.project, clips: [...fx.project.clips, clip] }, null);
    return clip;
  };

  it('test_split_command_leaving_one_microsecond_half_refused_state_unchanged', () => {
    const clip = offGridEnd();
    const before = projectStore.getState();
    const result = projectStore.apply(splitClipCommand(clip.id, 133_333));
    expect(result.ok).toBe(false);
    expect(projectStore.getState()).toBe(before);
  });

  it('test_actions_split_near_off_grid_end_refused_with_notice_and_no_history', () => {
    const clip = offGridEnd();
    projectStore.select({ kind: 'clip', id: clip.id });
    playbackStore.seek(133_333);
    splitSelectedAtPlayhead();
    expect(clipsOn(fx.v2.id)).toHaveLength(1);
    expect(projectStore.getState().canUndo).toBe(false);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.splitOutside');
  });

  it('test_split_command_exactly_one_frame_each_side_accepted', () => {
    const { store, clipB, v1 } = loadedStore();
    // B is 4..8 s; cut one frame (33 333 us) after its start
    expect(store.apply(splitClipCommand(clipB.id, 4_033_333)).ok).toBe(true);
    expect(clipsOf(store, v1.id)).toHaveLength(4);
  });
});

describe('M2 a locked track refuses a moved item', () => {
  it('test_actions_commit_move_onto_locked_track_refused_notice_locked_state_unchanged', () => {
    // Arrange: V2 locked, B dragged from V1 onto it
    projectStore.apply({ label: 'lock', run: (d) => void (d.tracks.find((t) => t.id === fx.v2.id)!.locked = true) });
    const before = projectStore.getState();
    // Act
    const ok = commitMove({ kind: 'clip', id: fx.clipB.id }, fx.v2.id, 4_000_000);
    // Assert
    expect(ok).toBe(false);
    expect(projectStore.getState()).toBe(before);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.locked');
  });

  it('test_actions_commit_move_within_locked_source_track_refused', () => {
    projectStore.apply({ label: 'lock', run: (d) => void (d.tracks.find((t) => t.id === fx.v1.id)!.locked = true) });
    expect(commitMove({ kind: 'clip', id: fx.clipC.id }, fx.v1.id, 20_000_000)).toBe(false);
    expect(clipsOn(fx.v1.id)[2]?.timelineStartUs).toBe(8_000_000);
  });
});

describe('M3 split fade-out', () => {
  it('test_split_second_half_shorter_than_fade_out_clamps_fade_out_and_passes_constraints', () => {
    // Arrange: B (4..8 s) with a 2 s fade-out; cut at 7.5 s leaves a 0.5 s second half
    const { store, clipB, v1 } = loadedStore();
    store.apply({ label: 'fade', run: (d) => void (d.clips.find((c) => c.id === clipB.id)!.fadeOutUs = 2_000_000) });
    // Act
    const result = store.apply(splitClipCommand(clipB.id, 7_500_000));
    // Assert
    expect(result.ok).toBe(true);
    const second = clipsOf(store, v1.id)[2];
    expect(second?.fadeOutUs).toBe(500_000);
    expect(checkProjectConstraints(store.getState().project!)).toEqual([]);
  });
});

describe('M4 bin drop uses the placed clip length', () => {
  it('test_actions_drop_asset_not_whole_frames_lands_flush_with_neighbour_start', () => {
    // Arrange: 10.02 s asset (300.6 frames: 10 s is placed); a V2 neighbour starts at 20 s; drop with the end 2 px short of it
    const odd = makeAsset({ id: '00000000-0000-4000-8000-00000000a0d1' });
    odd.probe.durationUs = 10_020_000;
    const neighbour = makeClip({ trackId: fx.v2.id, assetId: fx.asset.id, timelineStartUs: 20_000_000, sourceInUs: 0, sourceOutUs: 4_000_000 });
    projectStore.load({ ...fx.project, assets: [...fx.project.assets, odd], clips: [...fx.project.clips, neighbour] }, null);
    // Act
    const ok = dropAsset(odd.id, fx.v2.id, 9_960_000, 50 / 1_000_000);
    // Assert
    expect(ok).toBe(true);
    const placed = clipsOn(fx.v2.id)[0];
    expect(placed?.assetId).toBe(odd.id);
    expect((placed?.timelineStartUs ?? 0) + ((placed?.sourceOutUs ?? 0) - (placed?.sourceInUs ?? 0))).toBe(20_000_000);
  });
});
