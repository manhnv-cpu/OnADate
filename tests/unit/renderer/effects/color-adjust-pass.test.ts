// P12a (D2/D3): the preview colour pass. The uniform comes from the shared formula's colorParamsOf; the GLSL repeats adjustYuv8 in
// BT.709 limited YCbCr and is applied to the letterbox border too. Pixel values are checked by the golden (tests/golden), not here.
import { describe, expect, it } from 'vitest';
import type { ColorAdjustEffect } from '@shared/project/project-types';
import { FRAGMENT_SHADER } from '../../../../src/renderer/preview-engine/gl-shaders';
import { COLOR_ADJUST_GLSL, colorAdjustUniforms } from '../../../../src/renderer/preview-engine/passes/color-adjust-pass';

const colour = (brightness: number, contrast: number, saturation: number): ColorAdjustEffect => ({
  id: '00000000-0000-4000-8000-0000000c0201',
  kind: 'colorAdjust',
  brightness,
  contrast,
  saturation,
});

describe('colorAdjustPass', () => {
  it('test_colorAdjustUniforms_takes_first_colorAdjust_effect', () => {
    // Arrange
    const effects = [colour(0.2, 1.5, 1.5), colour(-1, 0, 0)];
    // Act
    const bcs = colorAdjustUniforms(effects);
    // Assert
    expect(bcs).toEqual([0.2, 1.5, 1.5]);
  });

  it('test_colorAdjustUniforms_no_effect_returns_0_1_1', () => {
    // Arrange + Act
    const bcs = colorAdjustUniforms([]);
    // Assert
    expect(bcs).toEqual([0, 1, 1]);
  });

  it('test_COLOR_ADJUST_GLSL_has_bt709_coefficients_and_identity_shortcut', () => {
    // Arrange
    const glsl = COLOR_ADJUST_GLSL;
    // Act
    const identity = glsl.indexOf('bcs == vec3(0.0, 1.0, 1.0)');
    // Assert: BT.709 luma weights, limited range scale (219/224 of 255), the formula's offset K = 128 + 255*B, trunc after clamp
    expect(glsl).toMatch(/vec3 colorAdjust\(vec3 rgb, vec3 bcs\)/);
    for (const coef of ['0.2126', '0.7152', '0.0722', '1.5748', '1.8556', '219.0', '224.0']) expect(glsl).toContain(coef);
    expect(identity).toBeGreaterThan(0);
    expect(glsl.slice(identity, identity + 60)).toContain('return rgb;');
    expect(glsl).toContain('128.0 + 255.0 * bcs.x');
    expect(glsl).toMatch(/floor\(clamp\(\(y - 128\.0\) \* bcs\.y \+ k, 0\.0, 255\.0\)\)/);
    expect(glsl).not.toMatch(/0\.299|0\.587|0\.114/); // not BT.601
  });

  it('test_FRAGMENT_SHADER_adjusts_colour_of_letterbox_border_too', () => {
    // Arrange + Act
    const line = FRAGMENT_SHADER.split('\n').find((l) => l.includes('colorAdjust(') && !l.includes('vec3 colorAdjust('));
    // Assert: D3, the export adjusts after `pad`, so the black border gets the same adjustment in preview
    expect(line?.trim()).toBe('vec3 rgb = colorAdjust(inside ? c.rgb : vec3(0.0), uBcs);');
  });
});
