// Snapping of a dragged position (AC-011). Pure functions: no DOM, no stores.
// Every result is either an exact neighbour edge / the playhead frame (when within `thresholdPx`) or on the frame grid
// `round(n * 1e6 / fps)`. Edges are returned EXACTLY (not re-rounded): a neighbour end can be 1 us off the grid after
// trims, and a clip placed 1 us away from it would leave a gap or an overlap the store rejects.
import { snapToFrameUs } from '@shared/time';
import type { Fps } from '@shared/time';

export interface SnapContext {
  fps: Fps;
  /** Start and end of every other item the dragged item may stick to. */
  edgesUs: number[];
  playheadUs: number;
  pxPerUs: number;
  thresholdPx: number;
  enabled: boolean;
}

/** Closest snap target within the threshold, or null. Edges win a tie with the playhead (they were listed first). */
function nearestTargetUs(candidateUs: number, ctx: SnapContext): number | null {
  if (!ctx.enabled || ctx.pxPerUs <= 0) return null;
  const limitUs = ctx.thresholdPx / ctx.pxPerUs;
  let best: number | null = null;
  let bestDistance = Infinity;
  const consider = (target: number): void => {
    const distance = Math.abs(candidateUs - target);
    if (distance <= limitUs && distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  };
  for (const edge of ctx.edgesUs) consider(edge);
  consider(snapToFrameUs(ctx.playheadUs, ctx.fps));
  return best;
}

export function snapPositionUs(candidateUs: number, ctx: SnapContext): number {
  return nearestTargetUs(candidateUs, ctx) ?? snapToFrameUs(candidateUs, ctx.fps);
}

/**
 * Start position for dragging an item of `durationUs`: its start OR its end sticks to a neighbour, whichever is closer.
 * Without a snap the start goes to the frame grid.
 */
export function snapMoveStartUs(startUs: number, durationUs: number, ctx: SnapContext): number {
  const startTarget = nearestTargetUs(startUs, ctx);
  const endTarget = nearestTargetUs(startUs + durationUs, ctx);
  if (startTarget !== null && (endTarget === null || Math.abs(startTarget - startUs) <= Math.abs(endTarget - (startUs + durationUs)))) {
    return startTarget;
  }
  if (endTarget !== null) return endTarget - durationUs;
  return snapToFrameUs(startUs, ctx.fps);
}
