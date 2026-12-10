// P12a (FR-023): `lutyuv` + `hue` for a clip's first ColorAdjustEffect, from the one shared formula. Placed after the clip's pad and
// 8-bit format (video-clip-chain.ts), so the letterbox border is adjusted too (D3). Defaults ⇒ no filter at all.
import { colorFilterParts, colorParamsOf } from '../../color-adjust-formula';
import type { Effect } from '../../project/project-types';

export function colorAdjustFilters(effects: Effect[]): string[] {
  return colorFilterParts(colorParamsOf(effects));
}
