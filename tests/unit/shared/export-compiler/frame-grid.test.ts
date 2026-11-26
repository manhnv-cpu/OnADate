import { describe, expect, it } from 'vitest';
import { clipOnFrameGrid } from '@shared/export-compiler/frame-grid';
import { frameToUs, snapToFrameUs } from '@shared/time';
import { makeClip } from '../../../support/project-builder';

const clip = (o: { start: number; inUs?: number; dur: number }) => makeClip({ trackId: 't', assetId: 'a', timelineStartUs: o.start, sourceInUs: o.inUs ?? 0, sourceOutUs: (o.inUs ?? 0) + o.dur });

describe('clipOnFrameGrid', () => {
  it('test_clipOnFrameGrid_start_1us_after_frame_rounds_to_that_frame', () => {
    // Arrange: frame 30 is 1 000 000 us at 30 fps
    const c = clip({ start: frameToUs(30, 30) + 1, dur: 1_000_000 });
    // Act
    const r = clipOnFrameGrid(c, 30);
    // Assert
    expect(r).toEqual({ ok: true, data: { startUs: frameToUs(30, 30), inUs: 0, durUs: 1_000_000 } });
  });

  it('test_clipOnFrameGrid_adjacent_clips_1us_off_grid_no_gap_no_overlap', () => {
    // Arrange: A ends 1 us after the grid, B starts there (the edge the timeline snap can leave 1 us off)
    const a = clip({ start: 0, dur: 1_000_001 });
    const b = clip({ start: 1_000_001, dur: 2_000_000 });
    // Act
    const ra = clipOnFrameGrid(a, 30);
    const rb = clipOnFrameGrid(b, 30);
    // Assert
    if (!ra.ok || !rb.ok) throw new Error('expected both clips to be valid');
    expect(ra.data.startUs + ra.data.durUs).toBe(rb.data.startUs);
    expect(rb.data.startUs).toBe(frameToUs(30, 30));
  });

  it('test_clipOnFrameGrid_sourceIn_1us_off_grid_snaps_to_frame', () => {
    // Arrange
    const c = clip({ start: 0, inUs: 2_000_001, dur: 1_000_000 });
    // Act
    const r = clipOnFrameGrid(c, 30);
    // Assert
    expect(r).toMatchObject({ ok: true, data: { inUs: snapToFrameUs(2_000_001, 30) } });
    expect(r.ok && r.data.inUs).toBe(2_000_000);
  });

  it('test_clipOnFrameGrid_60fps_uses_the_60fps_grid', () => {
    // Arrange: frame 3 at 60 fps = 50 000 us
    const c = clip({ start: 50_001, dur: 100_000 });
    // Act
    const r = clipOnFrameGrid(c, 60);
    // Assert
    expect(r).toEqual({ ok: true, data: { startUs: 50_000, inUs: 0, durUs: frameToUs(9, 60) - frameToUs(3, 60) } });
  });

  it('test_clipOnFrameGrid_sub_half_frame_clip_returns_VALIDATION_ERROR', () => {
    // Arrange: 10 ms is 0.3 of a frame at 30 fps
    const c = clip({ start: 0, dur: 10_000 });
    // Act
    const r = clipOnFrameGrid(c, 30);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'clip-too-short' } } });
  });
});
