// H1 (review 261115): a start that sticks by its END to a neighbour must reach the store unchanged. Whole-frame lengths such as
// frameToUs(2) - frameToUs(1) = 33 334 us make `neighbourStart - length` fall off the 30 fps grid; the command must not re-round it.
import { describe, expect, it } from 'vitest';
import { collectEdgesUs } from '../../../../src/renderer/features/timeline/commands/timeline-items';
import { moveItemCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { fitsOnTrack } from '../../../../src/renderer/features/timeline/drag-math';
import { snapMoveStartUs } from '../../../../src/renderer/features/timeline/snap';
import { itemsByTrack } from '../../../../src/renderer/features/timeline/commands/timeline-items';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { frameToUs } from '../../../../src/shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const PX_PER_US = 50 / 1_000_000;

/** V1 with a neighbour starting at `neighbourStartUs` and a mover of `lengthUs` far to the right. */
function scene(neighbourStartUs: number, lengthUs: number) {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0 });
  const neighbour = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: neighbourStartUs, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const mover = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 600_000_000, sourceInUs: 0, sourceOutUs: lengthUs });
  const project = makeProject({ assets: [asset], tracks: [v1], clips: [neighbour, mover] });
  const store = createProjectStore();
  store.load(project, null);
  const ref = { kind: 'clip', id: mover.id } as const;
  return { store, project, v1, ref, mover };
}

/** Drag the mover so its end is 3 px (60 000 us) short of the neighbour, snap, preview-check, then commit. */
function dragEndToNeighbour(neighbourStartUs: number, lengthUs: number) {
  const { store, project, v1, ref, mover } = scene(neighbourStartUs, lengthUs);
  const ctx = { fps: 30 as const, edgesUs: collectEdgesUs(project, [ref]), playheadUs: 0, pxPerUs: PX_PER_US, thresholdPx: 8, enabled: true };
  const snapped = Math.max(0, snapMoveStartUs(neighbourStartUs - lengthUs - 60_000, lengthUs, ctx));
  const previewValid = fitsOnTrack(itemsByTrack(project).get(v1.id) ?? [], ref, snapped, snapped + lengthUs, false);
  const result = store.apply(moveItemCommand(ref, { trackId: v1.id, startUs: snapped }));
  const placed = store.getState().project?.clips.find((c) => c.id === mover.id);
  return { snapped, previewValid, result, placed };
}

describe('snap then command', () => {
  it('test_snapMove_end_stuck_start_survives_moveItem_33334us_clip_before_frame7_neighbour', () => {
    // Arrange: neighbour at 233 333 (frame 7); mover 33 334 us long, so the flush start is 199 999 (not on the grid)
    const lengthUs = frameToUs(2, 30) - frameToUs(1, 30);
    // Act
    const { snapped, previewValid, result, placed } = dragEndToNeighbour(frameToUs(7, 30), lengthUs);
    // Assert: the preview said valid, so the store must accept it and the clip must end exactly where the neighbour starts
    expect(lengthUs).toBe(33_334);
    expect(snapped).toBe(199_999);
    expect(previewValid).toBe(true);
    expect(result.ok).toBe(true);
    expect(placed?.timelineStartUs).toBe(199_999);
  });

  it('test_snapMove_then_moveItem_flush_for_300_seeded_frame_length_pairs_never_overlaps_or_gaps', () => {
    // Arrange: seeded (frame k, length N) pairs; k >= N + 30 keeps the start away from the timeline origin edge
    let seed = 12345;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 300; i++) {
      const lengthFrames = 1 + Math.floor(rand() * 150);
      const k = lengthFrames + 30 + Math.floor(rand() * 1200);
      const neighbourStartUs = frameToUs(k, 30);
      const lengthUs = frameToUs(lengthFrames, 30);
      // Act
      const { snapped, previewValid, result, placed } = dragEndToNeighbour(neighbourStartUs, lengthUs);
      // Assert: flush with the neighbour, accepted, and stored exactly as previewed
      expect(snapped + lengthUs, `k=${k} N=${lengthFrames}`).toBe(neighbourStartUs);
      expect(previewValid).toBe(true);
      expect(result.ok, `k=${k} N=${lengthFrames}`).toBe(true);
      expect(placed?.timelineStartUs, `k=${k} N=${lengthFrames}`).toBe(snapped);
    }
  });
});
