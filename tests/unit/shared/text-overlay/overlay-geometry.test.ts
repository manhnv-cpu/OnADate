// Where the top-left corner of a text picture goes on the frame (ADR-005: one function, even pixels, normalised coordinates).
import { describe, expect, it } from 'vitest';
import { SUBTITLE_POSITION, overlayOriginPx } from '@shared/text-overlay/overlay-geometry';

describe('overlayGeometry', () => {
  it('test_overlayOrigin_center_anchor_returns_even_pixels', () => {
    // Arrange: odd picture sizes make the exact corner fall on a half pixel
    const frame = { width: 1920, height: 1080 };
    const size = { width: 501, height: 77 };
    // Act
    const { x, y } = overlayOriginPx({ x: 0.5, y: 0.9, anchor: 'center' }, size, frame);
    // Assert: 960 - 250.5 = 709.5 and 972 - 38.5 = 933.5, both settled on the even pixel next to them
    expect([x, y]).toEqual([710, 934]);
    expect(x % 2).toBe(0);
    expect(y % 2).toBe(0);
  });

  it('test_overlayOrigin_topLeft_anchor_puts_the_corner_on_the_point', () => {
    // Arrange + Act
    const { x, y } = overlayOriginPx({ x: 0.25, y: 0.1, anchor: 'topLeft' }, { width: 300, height: 40 }, { width: 1280, height: 720 });
    // Assert
    expect([x, y]).toEqual([320, 72]);
  });

  it('test_overlayOrigin_same_relative_place_at_720p_and_1080p', () => {
    // Arrange: the same text drawn at 1.5x size for the bigger frame
    const positions = [SUBTITLE_POSITION, { x: 0.2, y: 0.3, anchor: 'center' as const }, { x: 0.7, y: 0.55, anchor: 'topLeft' as const }];
    for (const pos of positions) {
      // Act
      const small = overlayOriginPx(pos, { width: 334, height: 52 }, { width: 1280, height: 720 });
      const big = overlayOriginPx(pos, { width: 501, height: 78 }, { width: 1920, height: 1080 });
      // Assert: after scaling the small frame by 1.5 the corners differ by at most the two even-pixel roundings
      expect(Math.abs(small.x * 1.5 - big.x)).toBeLessThanOrEqual(3);
      expect(Math.abs(small.y * 1.5 - big.y)).toBeLessThanOrEqual(3);
    }
  });

  it('test_overlayOrigin_may_be_negative_when_the_text_is_wider_than_the_frame_and_is_never_minus_zero', () => {
    // Arrange: a picture wider than the frame, centered; and a corner that rounds to zero
    const wide = overlayOriginPx({ x: 0.5, y: 0.5, anchor: 'center' }, { width: 2000, height: 100 }, { width: 1920, height: 1080 });
    const zero = overlayOriginPx({ x: 0.0004, y: 0, anchor: 'topLeft' }, { width: 10, height: 10 }, { width: 1920, height: 1080 });
    // Act + Assert
    expect(wide.x).toBe(-40);
    expect(Object.is(zero.x, 0)).toBe(true);
    expect(Object.is(zero.y, 0)).toBe(true);
  });

  it('test_overlayGeometry_subtitle_position_is_fixed_bottom_center', () => {
    // Arrange + Act + Assert: ADR-005, D5
    expect(SUBTITLE_POSITION).toEqual({ x: 0.5, y: 0.9, anchor: 'center' });
  });
});
