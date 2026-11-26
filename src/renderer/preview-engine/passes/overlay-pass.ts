// STUB (P07). Phase 10 owns this file and replaces the body; the types and the signature stay.
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';

/**
 * A rasterised text/subtitle layer; x, y, width, height are pixels of the target frame.
 * Ownership: the producer (phase 10) owns `bitmap` and closes it when it is replaced; the compositor owns only the GPU
 * texture it makes from it (gl-textures.ts: capped LRU, freed on eviction/dispose) and skips a bitmap that is already
 * closed (width 0). Produce a new ImageBitmap only when the text changes, not per frame.
 */
export interface OverlayBitmap {
  bitmap: ImageBitmap;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Overlays to draw on top of the picture at `tUs`, for a target frame of `frame` pixels. Stub: none. */
export function overlayBitmapsAt(_p: ProjectV1, _idx: TimelineIndex, _tUs: number, _frame: { width: number; height: number }): Promise<OverlayBitmap[]> {
  return Promise.resolve([]);
}
