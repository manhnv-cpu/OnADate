// STUB (P07). Phase 12 owns this file and replaces the bodies; the signatures stay.
import type { Effect } from '@shared/project/project-types';

/** GLSL ES 3.00 declaration spliced into the clip fragment shader. `bcs` = (brightness, contrast, saturation). */
export const COLOR_ADJUST_GLSL = `vec3 colorAdjust(vec3 rgb, vec3 bcs) {
  return rgb;
}`;

/** Uniform value for `bcs` taken from a clip's effects. Stub: no change (brightness 0, contrast 1, saturation 1). */
export function colorAdjustUniforms(_effects: Effect[]): [number, number, number] {
  return [0, 1, 1];
}
