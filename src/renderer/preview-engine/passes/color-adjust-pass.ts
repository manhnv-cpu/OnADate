// P12a (FR-023, D2): the preview side of the shared colour formula (src/shared/color-adjust-formula.ts, adjustYuv8). The shader
// takes the picture's RGB to 8-bit BT.709 limited YCbCr (the stills are swscale RGBA of BT.709 sources), applies the same formula
// (Y: trunc after clamp, chroma: round half up, both clamped to 0..255), and goes back to RGB. Defaults return the input untouched.
import { colorParamsOf } from '@shared/color-adjust-formula';
import type { Effect } from '@shared/project/project-types';

/** GLSL ES 3.00 declaration spliced into the clip fragment shader. `bcs` = (brightness, contrast, saturation). */
export const COLOR_ADJUST_GLSL = `vec3 colorAdjust(vec3 rgb, vec3 bcs) {
  if (bcs == vec3(0.0, 1.0, 1.0)) return rgb;
  vec3 c = rgb * 255.0;
  float ey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  float y = floor(16.0 + ey * 219.0 / 255.0 + 0.5);
  float u = floor(128.0 + (c.b - ey) / 1.8556 * 224.0 / 255.0 + 0.5);
  float v = floor(128.0 + (c.r - ey) / 1.5748 * 224.0 / 255.0 + 0.5);
  float k = 128.0 + 255.0 * bcs.x;
  y = floor(clamp((y - 128.0) * bcs.y + k, 0.0, 255.0));
  u = clamp(floor(128.0 + bcs.z * (u - 128.0) + 0.5), 0.0, 255.0);
  v = clamp(floor(128.0 + bcs.z * (v - 128.0) + 0.5), 0.0, 255.0);
  float l = (y - 16.0) * 255.0 / 219.0;
  float pb = (u - 128.0) * 255.0 / 224.0;
  float pr = (v - 128.0) * 255.0 / 224.0;
  vec3 back = vec3(l + 1.5748 * pr, l - 0.187324 * pb - 0.468124 * pr, l + 1.8556 * pb);
  return clamp(back / 255.0, 0.0, 1.0);
}`;

/** Uniform value for `bcs` from a clip's effects: its first colorAdjust effect, none ⇒ (0, 1, 1). */
export function colorAdjustUniforms(effects: Effect[]): [number, number, number] {
  const p = colorParamsOf(effects);
  return [p.brightness, p.contrast, p.saturation];
}
