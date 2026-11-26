// Pure helpers for the pointer drag: where an item may go. The store has the last word (constraints); these only keep
// the live preview honest and let the UI clamp a trim before it commits.
import type { ProjectV1, TrackKind } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { itemsByTrack, sameRef } from './commands/timeline-items';
import type { ItemRef, TimelineItem } from './commands/timeline-items';

/** `items` = the items of one track. Touching ends are fine; `allowOverlap` is for text and subtitle tracks. */
export function fitsOnTrack(items: readonly TimelineItem[], ref: ItemRef, startUs: number, endUs: number, allowOverlap: boolean): boolean {
  if (allowOverlap) return true;
  return items.every((i) => sameRef(i.ref, ref) || i.endUs <= startUs || i.startUs >= endUs);
}

export interface TrimBounds {
  minUs: number;
  maxUs: number;
}

/** Allowed timeline positions of the dragged edge: source range, one frame left, and the neighbour on video/audio tracks. */
export function trimBoundsUs(p: ProjectV1, ref: ItemRef, edge: 'start' | 'end'): TrimBounds {
  const minLenUs = frameToUs(1, p.settings.fps);
  const clip = ref.kind === 'clip' ? p.clips.find((c) => c.id === ref.id) : undefined;
  const item = (clip ? itemsByTrack(p).get(clip.trackId) : [...itemsByTrack(p).values()].flat())?.find((i) => sameRef(i.ref, ref));
  if (!item) throw new Error('item not found');
  if (!clip) {
    return edge === 'start' ? { minUs: 0, maxUs: item.endUs - minLenUs } : { minUs: item.startUs + minLenUs, maxUs: Infinity };
  }
  const others = (itemsByTrack(p).get(clip.trackId) ?? []).filter((i) => !sameRef(i.ref, ref));
  if (edge === 'start') {
    const prevEnd = others.filter((i) => i.startUs < item.startUs).reduce((m, i) => Math.max(m, i.endUs), 0);
    return { minUs: Math.max(prevEnd, clip.timelineStartUs - clip.sourceInUs), maxUs: item.endUs - minLenUs };
  }
  const assetUs = p.assets.find((a) => a.id === clip.assetId)?.probe.durationUs ?? clip.sourceOutUs;
  const nextStart = others.filter((i) => i.startUs > item.startUs).reduce((m, i) => Math.min(m, i.startUs), Infinity);
  return { minUs: item.startUs + minLenUs, maxUs: Math.min(nextStart, clip.timelineStartUs + (assetUs - clip.sourceInUs)) };
}

export interface LaneBox {
  trackId: string;
  kind: TrackKind;
  top: number;
  bottom: number;
  locked: boolean;
}

/** Track under the pointer, but only an unlocked one of the same kind as the dragged item's own track; else it stays where it was. */
export function laneAtY(lanes: readonly LaneBox[], y: number, kind: TrackKind, originTrackId: string): string {
  return lanes.find((l) => l.kind === kind && !l.locked && y >= l.top && y < l.bottom)?.trackId ?? originTrackId;
}
