import { describe, expect, it } from 'vitest';
import { fitsOnTrack, laneAtY, trimBoundsUs } from '../../../../src/renderer/features/timeline/drag-math';
import { itemsByTrack } from '../../../../src/renderer/features/timeline/commands/timeline-items';
import { frameToUs } from '../../../../src/shared/time';
import { makeFixture } from './timeline-fixtures';

describe('drag math', () => {
  it('test_dragMath_fits_on_track_rejects_overlap_accepts_touching_and_ignores_self', () => {
    const { project, v1, clipA, clipB } = makeFixture();
    const items = itemsByTrack(project).get(v1.id) ?? [];
    const ref = { kind: 'clip', id: clipB.id } as const;
    expect(fitsOnTrack(items, ref, 3_000_000, 7_000_000, false)).toBe(false); // runs into A
    expect(fitsOnTrack(items, ref, 4_000_000, 8_000_000, false)).toBe(true); // its own slot, touching A and C
    expect(fitsOnTrack(items, { kind: 'clip', id: clipA.id }, 12_000_000, 16_000_000, false)).toBe(true);
    expect(fitsOnTrack(items, ref, 3_000_000, 7_000_000, true)).toBe(true); // text/subtitle tracks may overlap
  });

  it('test_dragMath_trim_bounds_clip_start_limited_by_previous_clip_and_source_start', () => {
    const { project, clipB } = makeFixture();
    const b = trimBoundsUs(project, { kind: 'clip', id: clipB.id }, 'start');
    // B (4..8 s, source 0..4 s): cannot go left of A's end (4 s) nor right of end - 1 frame
    expect(b).toEqual({ minUs: 4_000_000, maxUs: 8_000_000 - frameToUs(1, 30) });
  });

  it('test_dragMath_trim_bounds_clip_end_limited_by_next_clip_and_asset_length', () => {
    const { project, clipA, clipC } = makeFixture();
    expect(trimBoundsUs(project, { kind: 'clip', id: clipA.id }, 'end')).toEqual({ minUs: frameToUs(1, 30), maxUs: 4_000_000 }); // B starts at 4 s
    // C is last: asset has 10 s, C uses 0..4 s from timeline 8 s => end <= 18 s
    expect(trimBoundsUs(project, { kind: 'clip', id: clipC.id }, 'end')).toEqual({ minUs: 8_000_000 + frameToUs(1, 30), maxUs: 18_000_000 });
  });

  it('test_dragMath_trim_bounds_overlay_and_cue_not_limited_by_neighbours', () => {
    const { project, overlay, cue } = makeFixture();
    expect(trimBoundsUs(project, { kind: 'textOverlay', id: overlay.id }, 'start')).toEqual({ minUs: 0, maxUs: 3_000_000 - frameToUs(1, 30) });
    expect(trimBoundsUs(project, { kind: 'subtitleCue', id: cue.id }, 'end').minUs).toBe(1_000_000 + frameToUs(1, 30));
    expect(trimBoundsUs(project, { kind: 'subtitleCue', id: cue.id }, 'end').maxUs).toBe(Infinity);
  });

  it('test_dragMath_lane_at_y_picks_same_kind_lane_under_pointer_else_origin', () => {
    const lanes = [
      { trackId: 'v1', kind: 'video' as const, top: 0, bottom: 60, locked: false },
      { trackId: 'v2', kind: 'video' as const, top: 60, bottom: 120, locked: false },
      { trackId: 'a1', kind: 'audio' as const, top: 120, bottom: 160, locked: false },
    ];
    expect(laneAtY(lanes, 90, 'video', 'v1')).toBe('v2');
    expect(laneAtY(lanes, 130, 'video', 'v1')).toBe('v1'); // audio lane: not compatible, stays
    expect(laneAtY(lanes, -50, 'video', 'v2')).toBe('v2');
  });

  it('test_dragMath_lane_at_y_skips_locked_lanes_and_stays_on_origin', () => {
    const lanes = [
      { trackId: 'v1', kind: 'video' as const, top: 0, bottom: 60, locked: false },
      { trackId: 'v2', kind: 'video' as const, top: 60, bottom: 120, locked: true },
      { trackId: 'v3', kind: 'video' as const, top: 120, bottom: 180, locked: false },
    ];
    expect(laneAtY(lanes, 90, 'video', 'v1')).toBe('v1'); // over the locked lane: stays
    expect(laneAtY(lanes, 150, 'video', 'v1')).toBe('v3');
  });
});
