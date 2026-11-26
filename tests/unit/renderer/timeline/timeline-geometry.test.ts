import { describe, expect, it } from 'vitest';
import {
  MAX_PX_PER_SECOND,
  MIN_PX_PER_SECOND,
  clampPxPerSecond,
  contentWidthPx,
  formatRulerLabel,
  rulerStepUs,
  quantizeWindowPx,
  pxPerSecondToPxPerUs,
  pxToUs,
  usToPx,
  visibleItems,
  visibleRangeUs,
} from '../../../../src/renderer/features/timeline/timeline-geometry';

const ZOOM_LEVELS = [MIN_PX_PER_SECOND, 1, 10, 50, 100, 400, MAX_PX_PER_SECOND];

describe('timeline geometry', () => {
  it('test_geometry_us_to_px_roundtrip_at_zoom_levels', () => {
    for (const pxPerSecond of ZOOM_LEVELS) {
      // Arrange
      const k = pxPerSecondToPxPerUs(pxPerSecond);
      for (const us of [0, 1, 33_333, 1_000_000, 123_456_789, 3_599_999_999]) {
        // Act
        const back = pxToUs(usToPx(us, k), k);
        // Assert: exact for integer microseconds (pxToUs rounds)
        expect(back).toBe(us);
      }
    }
  });

  it('test_geometry_px_to_us_never_negative_zero_or_fractional', () => {
    const k = pxPerSecondToPxPerUs(50);
    expect(Object.is(pxToUs(-0.000001, k), 0)).toBe(true);
    expect(Number.isInteger(pxToUs(123.456, k))).toBe(true);
  });

  it('test_geometry_clamp_zoom_stays_in_range_and_rejects_nan', () => {
    expect(clampPxPerSecond(0.0001)).toBe(MIN_PX_PER_SECOND);
    expect(clampPxPerSecond(1e9)).toBe(MAX_PX_PER_SECOND);
    expect(clampPxPerSecond(Number.NaN)).toBe(50);
  });

  it('test_geometry_visible_items_only_in_viewport', () => {
    // Arrange: 200 clips of 4 s every 5 s = 1 000 s; 50 px/s, viewport 1 000 px scrolled to 20 s (px 1 000)
    const items = Array.from({ length: 200 }, (_, i) => ({ id: i, startUs: i * 5_000_000, endUs: i * 5_000_000 + 4_000_000 }));
    const k = pxPerSecondToPxPerUs(50);
    // Act
    const range = visibleRangeUs(1_000, 1_000, k, 0);
    const seen = visibleItems(items, range);
    // Assert: window is 20 s .. 40 s; clips 4 (20-24) .. 7 (35-39); clip 3 ends at 19 s, clip 8 starts at 40 s
    expect(range).toEqual({ fromUs: 20_000_000, toUs: 40_000_000 });
    expect(seen.map((i) => i.id)).toEqual([4, 5, 6, 7]);
  });

  it('test_geometry_visible_items_includes_item_straddling_left_edge', () => {
    const items = [{ id: 'long', startUs: 0, endUs: 100_000_000 }];
    const seen = visibleItems(items, { fromUs: 50_000_000, toUs: 60_000_000 });
    expect(seen).toHaveLength(1);
  });

  it('test_geometry_visible_range_overscan_widens_both_sides_and_floors_at_zero', () => {
    const k = pxPerSecondToPxPerUs(100);
    expect(visibleRangeUs(0, 500, k, 100)).toEqual({ fromUs: 0, toUs: 6_000_000 });
    expect(visibleRangeUs(1_000, 500, k, 100)).toEqual({ fromUs: 9_000_000, toUs: 16_000_000 });
  });

  it('test_geometry_visible_items_touching_range_boundary_excluded', () => {
    const items = [{ id: 'before', startUs: 0, endUs: 10 }, { id: 'after', startUs: 20, endUs: 30 }];
    expect(visibleItems(items, { fromUs: 10, toUs: 20 })).toEqual([]);
  });

  it('test_geometry_content_width_covers_duration_plus_room_and_at_least_viewport', () => {
    const k = pxPerSecondToPxPerUs(50);
    expect(contentWidthPx(0, k, 1_200)).toBe(1_200);
    expect(contentWidthPx(100_000_000, k, 1_200)).toBeGreaterThanOrEqual(5_000 + 600);
  });

  it('test_geometry_ruler_step_gives_at_least_70px_between_labels_at_every_zoom', () => {
    for (const pxPerSecond of ZOOM_LEVELS) {
      const k = pxPerSecondToPxPerUs(pxPerSecond);
      const step = rulerStepUs(k);
      expect(step * k).toBeGreaterThanOrEqual(70);
      expect(Number.isInteger(step)).toBe(true);
    }
    expect(rulerStepUs(pxPerSecondToPxPerUs(50))).toBe(2_000_000); // 100 px
    expect(rulerStepUs(pxPerSecondToPxPerUs(MAX_PX_PER_SECOND))).toBe(100_000);
  });

  it('test_geometry_ruler_label_m_ss_with_tenths_only_below_one_second_steps', () => {
    expect(formatRulerLabel(0, 2_000_000)).toBe('0:00');
    expect(formatRulerLabel(65_000_000, 5_000_000)).toBe('1:05');
    expect(formatRulerLabel(3_725_000_000, 5_000_000)).toBe('1:02:05');
    expect(formatRulerLabel(1_300_000, 100_000)).toBe('0:01.3');
  });

  it('test_geometry_quantize_window_rounds_outwards_and_floors_at_zero', () => {
    expect(quantizeWindowPx(-10, 100, 512)).toEqual({ fromPx: 0, toPx: 512 });
    expect(quantizeWindowPx(600, 1100, 512)).toEqual({ fromPx: 512, toPx: 1536 });
  });
});
