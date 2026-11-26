// P12 replaces the body: lutyuv/hue filters for a clip's ColorAdjustEffect list. Until then a clip has no colour stage.
import type { Effect } from '../../project/project-types';

export function colorAdjustFilters(_effects: Effect[]): string[] {
  return [];
}
