// Read-side helpers shared by the edit commands and the timeline UI: one flat view over clips, text overlays and
// subtitle cues, the list of edges items may snap to, and the frame-grid alignment rule the commands apply.
import type { ProjectV1 } from '@shared/project/project-types';
import { clipEndUs } from '@shared/project/timeline-index';
import { snapToFrameUs } from '@shared/time';

export type ItemKind = 'clip' | 'textOverlay' | 'subtitleCue';
export interface ItemRef {
  kind: ItemKind;
  id: string;
}
export interface TimelineItem {
  ref: ItemRef;
  trackId: string;
  startUs: number;
  endUs: number;
}

export const refKey = (r: ItemRef): string => `${r.kind}:${r.id}`;
export const sameRef = (a: ItemRef, b: ItemRef): boolean => a.kind === b.kind && a.id === b.id;

export function listItems(p: ProjectV1): TimelineItem[] {
  const out: TimelineItem[] = [];
  for (const c of p.clips) out.push({ ref: { kind: 'clip', id: c.id }, trackId: c.trackId, startUs: c.timelineStartUs, endUs: clipEndUs(c) });
  for (const o of p.textOverlays) {
    out.push({ ref: { kind: 'textOverlay', id: o.id }, trackId: o.trackId, startUs: o.timelineStartUs, endUs: o.timelineStartUs + o.durationUs });
  }
  for (const c of p.subtitleCues) out.push({ ref: { kind: 'subtitleCue', id: c.id }, trackId: c.trackId, startUs: c.startUs, endUs: c.endUs });
  return out;
}

export function findItem(p: ProjectV1, ref: ItemRef): TimelineItem | undefined {
  return listItems(p).find((i) => sameRef(i.ref, ref));
}

/** Items per track, sorted by start. */
export function itemsByTrack(p: ProjectV1): Map<string, TimelineItem[]> {
  const map = new Map<string, TimelineItem[]>();
  for (const item of listItems(p)) {
    const list = map.get(item.trackId);
    if (list) list.push(item);
    else map.set(item.trackId, [item]);
  }
  for (const list of map.values()) list.sort((a, b) => a.startUs - b.startUs);
  return map;
}

/** Start and end of every item except those in `exclude` (the ones being dragged), plus 0 (the timeline start). */
export function collectEdgesUs(p: ProjectV1, exclude: readonly ItemRef[] = []): number[] {
  const skip = new Set(exclude.map(refKey));
  const edges = [0];
  for (const i of listItems(p)) {
    if (skip.has(refKey(i.ref))) continue;
    edges.push(i.startUs, i.endUs);
  }
  return edges;
}

/**
 * Where a position goes when a command receives it: onto the frame grid `round(n * 1e6 / fps)` (AC-011), unless it is
 * exactly another item's edge, or (with `lengthUs`) its END is exactly another item's edge. Edges stay exact because a
 * neighbour's end can be 1 us off the grid after trims, and a start re-rounded away from it overlaps or leaves a gap.
 */
export function alignUs(p: ProjectV1, us: number, exclude: readonly ItemRef[] = [], lengthUs?: number): number {
  const grid = snapToFrameUs(us, p.settings.fps);
  const edges = collectEdgesUs(p, exclude);
  return edges.includes(us) || (lengthUs !== undefined && edges.includes(us + lengthUs)) ? us : grid;
}
