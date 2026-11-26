// Fix round 2 (re-review 1): R1-1 drop end-edge alignment, R1-2 source/trim locks, R1-3 split refusal code and 1 us tolerance.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { splitClipCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { commitMove, commitTrim, dropAsset, splitSelectedAtPlayhead } from '../../../../src/renderer/features/timeline/timeline-actions';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { playbackStore } from '../../../../src/renderer/state/playback-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { frameToUs } from '../../../../src/shared/time';
import { makeAsset, makeClip } from '../../../support/project-builder';
import { makeFixture } from './timeline-fixtures';

let fx: ReturnType<typeof makeFixture>;
const project = () => projectStore.getState().project!;
const clipsOn = (trackId: string) => project().clips.filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs);
const lock = (trackId: string) => projectStore.apply({ label: 'lock', run: (d) => void (d.tracks.find((t) => t.id === trackId)!.locked = true) });

beforeEach(() => {
  fx = makeFixture();
  projectStore.load(fx.project, null);
  playbackStore.seek(0);
  timelineUi.set({ pxPerSecond: 50, snapEnabled: true, rippleEnabled: false, notice: null });
});
afterEach(() => projectStore.close());

describe('R1-1 a bin drop that sticks by its end keeps the exact start', () => {
  it('test_actions_drop_asset_133334us_next_to_frame53_neighbour_lands_flush_exact', () => {
    // Arrange: asset of 133 334 us = 4 whole frames, placed 133 333 us long; V2 neighbour at frame 53 (1 766 667 us).
    // The flush start 1 633 334 is off the 30 fps grid (frame 49 = 1 633 333): re-rounding it leaves a 1 us gap.
    const tiny = makeAsset({ id: '00000000-0000-4000-8000-00000000a0e1' });
    tiny.probe.durationUs = 133_334;
    const neighbourStart = frameToUs(53, 30);
    const neighbour = makeClip({ trackId: fx.v2.id, assetId: fx.asset.id, timelineStartUs: neighbourStart, sourceInUs: 0, sourceOutUs: 4_000_000 });
    projectStore.load({ ...fx.project, assets: [...fx.project.assets, tiny], clips: [...fx.project.clips, neighbour] }, null);
    // Act: the end lands 2 px (40 000 us) short of the neighbour
    const ok = dropAsset(tiny.id, fx.v2.id, neighbourStart - 133_333 - 40_000, 50 / 1_000_000);
    // Assert
    expect(ok).toBe(true);
    const placed = clipsOn(fx.v2.id)[0];
    expect(placed?.assetId).toBe(tiny.id);
    expect(placed?.timelineStartUs).toBe(1_633_334);
    expect((placed?.timelineStartUs ?? 0) + ((placed?.sourceOutUs ?? 0) - (placed?.sourceInUs ?? 0))).toBe(neighbourStart);
  });
});

describe('R1-2 locks on the source track and on trim', () => {
  it('test_actions_commit_move_from_locked_source_to_unlocked_destination_refused', () => {
    // Arrange: only V1 (the source) is locked; V2 is free
    lock(fx.v1.id);
    const before = projectStore.getState();
    // Act
    const ok = commitMove({ kind: 'clip', id: fx.clipB.id }, fx.v2.id, 4_000_000);
    // Assert
    expect(ok).toBe(false);
    expect(projectStore.getState()).toBe(before);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.locked');
  });

  it('test_actions_commit_trim_on_locked_track_refused_state_unchanged', () => {
    lock(fx.v1.id);
    const before = projectStore.getState();
    expect(commitTrim({ kind: 'clip', id: fx.clipB.id }, 'end', 7_000_000)).toBe(false);
    expect(projectStore.getState()).toBe(before);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.locked');
  });

  it('test_actions_commit_trim_on_unlocked_track_still_works', () => {
    expect(commitTrim({ kind: 'clip', id: fx.clipB.id }, 'end', 7_000_000)).toBe(true);
  });
});

describe('R1-3 split refusal is pinned and tolerates 1 us under one frame', () => {
  const offGrid = (startUs: number, lengthUs: number) => {
    const clip = makeClip({ trackId: fx.v2.id, assetId: fx.asset.id, timelineStartUs: startUs, sourceInUs: 0, sourceOutUs: lengthUs });
    projectStore.load({ ...fx.project, clips: [...fx.project.clips, clip] }, null);
    return clip;
  };

  it('test_split_sliver_refusal_is_INTERNAL_with_fixed_reason_and_state_unchanged', () => {
    // PM ruling: INTERNAL until the store has a typed rejection; the reason text is fixed and carries no path.
    const clip = offGrid(33_334, 100_000);
    const before = projectStore.getState();
    const result = projectStore.apply(splitClipCommand(clip.id, 133_333)); // second half = 1 us
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INTERNAL');
      expect(result.error.details?.cause).toBe('split leaves a part shorter than one frame');
    }
    expect(projectStore.getState()).toBe(before);
  });

  it('test_split_half_one_microsecond_under_a_frame_accepted_by_command_and_action', () => {
    // Arrange: clip starts at 1 us (off grid); cutting at frame 1 (33 333) leaves 33 332 = minUs - 1 on the left
    const clip = offGrid(1, 100_000);
    projectStore.select({ kind: 'clip', id: clip.id });
    playbackStore.seek(33_333);
    // Act
    splitSelectedAtPlayhead();
    // Assert
    expect(timelineUi.get().notice).toBeNull();
    const halves = clipsOn(fx.v2.id);
    expect(halves.map((c) => c.sourceOutUs - c.sourceInUs)).toEqual([33_332, 66_668]);
  });

  it('test_split_half_two_microseconds_under_a_frame_still_refused', () => {
    const clip = offGrid(2, 100_000); // cut at 33 333: left half 33 331 = minUs - 2
    projectStore.select({ kind: 'clip', id: clip.id });
    playbackStore.seek(33_333);
    splitSelectedAtPlayhead();
    expect(clipsOn(fx.v2.id)).toHaveLength(1);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.splitOutside');
  });
});
