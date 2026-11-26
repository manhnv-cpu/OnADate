// fit-contain of a proxy into the frame: the formula the P00 spike fixed for preview AND export (spike wave 2A, section 9).
import { describe, expect, it } from 'vitest';
import { fitContain } from '../../../../src/renderer/preview-engine/layout';

describe('layout', () => {
  it('test_layout_fitContain_same_aspect_fills_the_box', () => {
    // Arrange + Act
    const r = fitContain(1280, 720, 1920, 1080);
    // Assert
    expect(r).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
  });

  it('test_layout_fitContain_portrait_source_is_pillarboxed_centered', () => {
    // Arrange + Act: 720x1280 into 1920x1080 => 608x1080 at x=656 (value fixed in the P00 spike)
    const r = fitContain(720, 1280, 1920, 1080);
    // Assert
    expect(r).toEqual({ x: 656, y: 0, w: 608, h: 1080 });
  });

  it('test_layout_fitContain_landscape_source_in_vertical_project_is_letterboxed', () => {
    // Arrange + Act
    const r = fitContain(1280, 720, 1080, 1920);
    // Assert: 1080 wide, 608 high (607.5 rounds up), centered vertically with floor
    expect(r).toEqual({ x: 0, y: 656, w: 1080, h: 608 });
  });

  it('test_layout_fitContain_unknown_source_size_returns_null', () => {
    // Arrange + Act + Assert: a video that has no dimensions yet must not divide by zero
    expect(fitContain(0, 0, 1920, 1080)).toBeNull();
  });
});
