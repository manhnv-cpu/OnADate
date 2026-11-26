// STUB (P07). Phase 12 owns this file and replaces the body; the signature stays.
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';

/** How much of `clip` shows at `tUs` (crossfade weight) and how far it is faded to black. Stub: a hard cut. */
export function transitionStateAt(_p: ProjectV1, _idx: TimelineIndex, _clip: Clip, _tUs: number): { opacity: number; blackMix: number } {
  return { opacity: 1, blackMix: 0 };
}
