// FR-023 / AC-026: the one colour formula. Export (lutyuv + hue), the preview shader and these numbers all come from it.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COLOR,
  adjustYuv8,
  assertColorParams,
  colorFilterParts,
  colorParamsOf,
  isDefaultColor,
} from '@shared/color-adjust-formula';
import type { ColorAdjustEffect } from '@shared/project/project-types';

const effect = (brightness: number, contrast: number, saturation: number): ColorAdjustEffect => ({
  id: '00000000-0000-4000-8000-0000000c0101',
  kind: 'colorAdjust',
  brightness,
  contrast,
  saturation,
});

describe('colorAdjustFormula', () => {
  it('test_colorFormula_default_is_default_and_emits_no_filter', () => {
    // Arrange
    const none = colorParamsOf([]);
    // Act
    const parts = colorFilterParts(DEFAULT_COLOR);
    // Assert
    expect(DEFAULT_COLOR).toEqual({ brightness: 0, contrast: 1, saturation: 1 });
    expect(none).toEqual(DEFAULT_COLOR);
    expect(isDefaultColor(none)).toBe(true);
    expect(isDefaultColor({ brightness: 0, contrast: 1, saturation: 1.05 })).toBe(false);
    expect(parts).toEqual([]);
    expect(adjustYuv8(146, 117, 115, DEFAULT_COLOR)).toEqual([146, 117, 115]);
  });

  it('test_colorFormula_colorParamsOf_takes_the_first_colorAdjust_effect', () => {
    // Arrange
    const effects = [effect(0.2, 1.5, 1.5), effect(-1, 0, 0)];
    // Act
    const p = colorParamsOf(effects);
    // Assert
    expect(p).toEqual({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  });

  it('test_colorFormula_adjustYuv8_y146_u117_v115_b02_c15_s15_returns_206_112_109', () => {
    // Arrange: the fixture's background at (960,810) and the AC-026 setting
    const p = { brightness: 0.2, contrast: 1.5, saturation: 1.5 };
    // Act
    const out = adjustYuv8(146, 117, 115, p);
    // Assert: Y = trunc(18*1.5 + 179) = 206; U = round(128 - 16.5) = 112; V = round(128 - 19.5) = 109
    expect(out).toEqual([206, 112, 109]);
  });

  it('test_colorFormula_adjustYuv8_clamps_y_0_255_truncates', () => {
    // Arrange
    const bright = { brightness: 1, contrast: 2, saturation: 3 };
    const dark = { brightness: -1, contrast: 2, saturation: 0 };
    const half = { brightness: 0.5, contrast: 2, saturation: 1 };
    // Act
    const hi = adjustYuv8(255, 255, 0, bright);
    const lo = adjustYuv8(0, 200, 10, dark);
    const mid = adjustYuv8(130, 128, 128, half);
    // Assert: Y and U/V never leave 0..255; a fractional Y is cut, not rounded ((130-128)*2 + 255.5 = 259.5 -> 255; K = 255.5)
    expect(hi).toEqual([255, 255, 0]);
    expect(lo).toEqual([0, 128, 128]);
    expect(mid[0]).toBe(255);
    expect(adjustYuv8(100, 128, 128, { brightness: 0.5, contrast: 0.5, saturation: 1 })).toEqual([241, 128, 128]); // -14 + 255.5 = 241.5
  });

  it('test_colorFormula_contrast_only_emits_lutyuv_without_hue', () => {
    // Arrange
    const p = { brightness: 0, contrast: 1.25, saturation: 1 };
    // Act
    const parts = colorFilterParts(p);
    // Assert
    expect(parts).toEqual(['lutyuv=y=(val-128)*1.250000+128.000000']);
  });

  it('test_colorFormula_saturation_only_emits_hue_without_lutyuv', () => {
    // Arrange
    const p = { brightness: 0, contrast: 1, saturation: 0.5 };
    // Act
    const parts = colorFilterParts(p);
    // Assert
    expect(parts).toEqual(['hue=s=0.500000']);
  });

  it('test_colorFormula_nondefault_emits_lutyuv_then_hue', () => {
    // Arrange
    const p = { brightness: 0.2, contrast: 1.5, saturation: 1.5 };
    // Act
    const parts = colorFilterParts(p);
    // Assert
    expect(parts).toEqual(['lutyuv=y=(val-128)*1.500000+179.000000', 'hue=s=1.500000']);
  });

  it('test_colorFormula_negative_offset_written_with_minus_sign', () => {
    // Arrange: K = 128 - 255 = -127
    const p = { brightness: -1, contrast: 1.8, saturation: 1 };
    // Act
    const parts = colorFilterParts(p);
    // Assert
    expect(parts).toEqual(['lutyuv=y=(val-128)*1.800000-127.000000']);
  });

  it.each([
    { brightness: 1.01, contrast: 1, saturation: 1 },
    { brightness: -1.01, contrast: 1, saturation: 1 },
    { brightness: 0, contrast: -0.01, saturation: 1 },
    { brightness: 0, contrast: 2.01, saturation: 1 },
    { brightness: 0, contrast: 1, saturation: 3.01 },
    { brightness: 0, contrast: 1, saturation: -0.01 },
    { brightness: Number.NaN, contrast: 1, saturation: 1 },
    { brightness: 0, contrast: Number.POSITIVE_INFINITY, saturation: 1 },
  ])('test_colorFormula_out_of_range_param_throws_RangeError (%o)', (p) => {
    // Arrange + Act + Assert: the filter text and the formula refuse anything outside the project schema
    expect(() => assertColorParams(p)).toThrow(RangeError);
    expect(() => colorFilterParts(p)).toThrow(RangeError);
    expect(() => adjustYuv8(128, 128, 128, p)).toThrow(RangeError);
  });

  it('test_colorFormula_range_edges_accepted', () => {
    // Arrange + Act + Assert
    expect(() => assertColorParams({ brightness: -1, contrast: 0, saturation: 0 })).not.toThrow();
    expect(() => assertColorParams({ brightness: 1, contrast: 2, saturation: 3 })).not.toThrow();
  });
});
