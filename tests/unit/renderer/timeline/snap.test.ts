import { describe, expect, it } from 'vitest';
import { snapMoveStartUs, snapPositionUs } from '../../../../src/renderer/features/timeline/snap';
import type { SnapContext } from '../../../../src/renderer/features/timeline/snap';
import { snapToFrameUs } from '../../../../src/shared/time';

const PX_PER_US = 50 / 1_000_000; // 50 px per second: 8 px = 160 000 us
const ctx = (o: Partial<SnapContext> = {}): SnapContext => ({ fps: 30, edgesUs: [], playheadUs: 0, pxPerUs: PX_PER_US, thresholdPx: 8, enabled: true, ...o });

/** Small seeded PRNG (mulberry32) so the 1 000 positions are the same on every run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('snapPositionUs', () => {
  it('test_snap_30fps_drop_anywhere_start_is_round_n_1e6_over_fps', () => {
    // Arrange: 1 000 seeded positions over 10 minutes, no edge or playhead close enough to catch them
    const rand = seeded(7);
    const context = ctx({ edgesUs: [], playheadUs: -1_000_000_000 });
    for (let i = 0; i < 1000; i++) {
      const candidate = Math.floor(rand() * 600_000_000);
      // Act
      const snapped = snapPositionUs(candidate, context);
      // Assert: AC-011, start = round(n * 1e6 / fps) for an integer n, and it is the nearest frame
      const n = Math.round((snapped * 30) / 1_000_000);
      expect(snapped).toBe(Math.round((n * 1_000_000) / 30));
      expect(Math.abs(snapped - candidate)).toBeLessThanOrEqual(16_667);
    }
  });

  it('test_snap_within_8px_of_clip_edge_sticks_to_edge', () => {
    // Arrange: an edge that is not on the frame grid; candidate 5 px (100 000 us) after it
    const edge = 5_000_017;
    // Act
    const snapped = snapPositionUs(edge + 100_000, ctx({ edgesUs: [edge] }));
    // Assert: exactly the edge, not its nearest frame (a 1 us gap or overlap would be rejected by the store)
    expect(snapped).toBe(edge);
  });

  it('test_snap_9px_from_edge_uses_frame_grid', () => {
    // Arrange: 9 px = 180 000 us after the edge
    const edge = 5_000_017;
    const candidate = edge + 180_000;
    // Act
    const snapped = snapPositionUs(candidate, ctx({ edgesUs: [edge] }));
    // Assert
    expect(snapped).toBe(snapToFrameUs(candidate, 30));
    expect(snapped).not.toBe(edge);
  });

  it('test_snap_disabled_still_frame_aligned', () => {
    // Arrange: 1 px from an edge, snapping off
    const edge = 5_000_017;
    const candidate = edge + 20_000;
    // Act
    const snapped = snapPositionUs(candidate, ctx({ edgesUs: [edge], enabled: false }));
    // Assert
    expect(snapped).toBe(snapToFrameUs(candidate, 30));
    expect(snapped).not.toBe(edge);
  });

  it('test_snap_playhead_within_threshold_sticks_to_playhead_frame', () => {
    // Arrange: playhead mid-frame; candidate 3 px away
    const playheadUs = 2_000_010;
    // Act
    const snapped = snapPositionUs(playheadUs + 60_000, ctx({ playheadUs }));
    // Assert: the playhead's frame (seek can leave it between frames)
    expect(snapped).toBe(snapToFrameUs(playheadUs, 30));
  });

  it('test_snap_two_edges_in_range_picks_nearest', () => {
    // Arrange: edges 4 px and 2 px away on opposite sides
    const near = 3_000_000;
    const far = 3_160_000;
    // Act
    const snapped = snapPositionUs(3_040_000, ctx({ edgesUs: [far, near], playheadUs: -1_000_000_000 }));
    // Assert
    expect(snapped).toBe(near);
  });

  it('test_snap_60fps_grid_is_round_n_1e6_over_60', () => {
    // Arrange / Act
    const snapped = snapPositionUs(1_000_000 + 5_000, ctx({ fps: 60, playheadUs: -1_000_000_000, enabled: false }));
    // Assert: frame 60 = 1 000 000 us, frame 61 = 1 016 667 us
    expect(snapped).toBe(1_000_000);
  });
});

describe('snapMoveStartUs', () => {
  it('test_snapMove_clip_end_near_neighbor_start_snaps_end_to_it', () => {
    // Arrange: a 2 s clip whose end is 4 px (80 000 us) before a neighbour that starts at 10 s
    const durationUs = 2_000_000;
    const startUs = 10_000_000 - durationUs - 80_000;
    // Act
    const snapped = snapMoveStartUs(startUs, durationUs, ctx({ edgesUs: [10_000_000], playheadUs: -1_000_000_000 }));
    // Assert: the clip now ends exactly at the neighbour's start
    expect(snapped).toBe(10_000_000 - durationUs);
  });

  it('test_snapMove_closer_of_start_and_end_wins', () => {
    // Arrange: start 6 px (120 000 us) after edge A, end 2 px (40 000 us) before edge B
    const durationUs = 2_000_000;
    const a = 5_000_000;
    const b = 5_000_000 + 120_000 + durationUs + 40_000;
    // Act
    const snapped = snapMoveStartUs(a + 120_000, durationUs, ctx({ edgesUs: [a, b], playheadUs: -1_000_000_000 }));
    // Assert
    expect(snapped).toBe(b - durationUs);
  });

  it('test_snapMove_disabled_returns_frame_aligned_start', () => {
    const snapped = snapMoveStartUs(1_234_567, 2_000_000, ctx({ edgesUs: [1_234_000], enabled: false }));
    expect(snapped).toBe(snapToFrameUs(1_234_567, 30));
  });
});
