// What the preview needs at time t, as pure functions of the project index: which clips are on screen / audible now,
// which ones to preroll, and which source time each one must show.
import { fromMediaUrl } from '@shared/media-url';
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import { activeItemsAt } from '@shared/project/timeline-index';
import type { ActiveItems, TimelineIndex } from '@shared/project/timeline-index';
import type { DerivedInfo } from '../state/derived-store';

/** The next clip of a track gets an element, parked on its first frame, this long before it starts (no stall at the cut). */
export const PREROLL_US = 1_000_000;
/**
 * A clip start may sit 1 us off the frame grid (P05 ruling: edge-stuck starts). A playhead snapped to the grid can then land
 * 1 us before the clip that owns that frame, or inside a 1 us hole between two clips. Looking this far ahead picks the
 * owning clip and never shows a gap at a cut.
 */
export const EDGE_TOLERANCE_US = 2;

export type DerivedUrls = ReadonlyMap<string, Pick<DerivedInfo, 'proxyUrl'>>;
export interface WantedClip {
  clip: Clip;
  trackId: string;
  url: string; // always a valid beto-media: URL
  state: 'active' | 'upcoming';
  visual: boolean;
  audible: boolean;
}

/** Time inside the proxy that `clip` shows at timeline time `tUs`, kept inside [sourceIn, sourceOut). */
export function sourceTimeUs(clip: Clip, tUs: number): number {
  return Math.min(clip.sourceOutUs - 1, Math.max(clip.sourceInUs, clip.sourceInUs + (tUs - clip.timelineStartUs)));
}

/**
 * Clips active at `tUs` with the edge tolerance: per lane, what is active EDGE_TOLERANCE_US ahead wins, else what is active
 * now (so the tail of a clip before a 1 us hole is still shown). Video lanes are low -> high order (last drawn on top).
 */
export function activeAt(idx: TimelineIndex, tUs: number): ActiveItems {
  const now = activeItemsAt(idx, tUs);
  const ahead = activeItemsAt(idx, tUs + EDGE_TOLERANCE_US);
  const aheadLanes = new Map(ahead.video.map((l) => [l.trackId, l]));
  const nowLanes = new Map(now.video.map((l) => [l.trackId, l]));
  const video = idx.videoLanes.flatMap(({ track }) => {
    const lane = aheadLanes.get(track.id) ?? nowLanes.get(track.id);
    return lane ? [lane] : [];
  });
  const seen = new Set(ahead.audio.map((c) => c.id));
  return { ...ahead, video, audio: [...ahead.audio, ...now.audio.filter((c) => !seen.has(c.id))] };
}

/** Video lanes with a clip on screen at `tUs`, low -> high order. */
export const activeVideoAt = (idx: TimelineIndex, tUs: number): { trackId: string; clips: Clip[] }[] => activeAt(idx, tUs).video;

/** Same rule as the audio lane of buildTimelineIndex (shared/project/timeline-index.ts); a unit test keeps them equal. */
function isAudible(idx: TimelineIndex, clip: Clip): boolean {
  const track = idx.trackById.get(clip.trackId);
  if (!track || track.muted) return false;
  if (track.kind === 'audio') return true;
  return track.kind === 'video' && clip.audioEnabled && idx.assetById.get(clip.assetId)?.probe.hasAudio === true;
}

function mediaUrl(derived: DerivedUrls, assetId: string): string | null {
  const url = derived.get(assetId)?.proxyUrl;
  if (!url) return null;
  try {
    fromMediaUrl(url); // only beto-media://local/<clean absolute path> is ever loaded
    return url;
  } catch {
    return null;
  }
}

/** Clips that start in (afterUs, untilUs], by binary search on the start-sorted list of a track. */
function startingBetween(list: Clip[], afterUs: number, untilUs: number): Clip[] {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((list[mid]?.timelineStartUs ?? Infinity) <= afterUs) lo = mid + 1;
    else hi = mid;
  }
  const found: Clip[] = [];
  for (let i = lo; i < list.length; i++) {
    const c = list[i];
    if (!c || c.timelineStartUs > untilUs) break;
    found.push(c);
  }
  return found;
}

export function wantedClips(idx: TimelineIndex, derived: DerivedUrls, tUs: number): WantedClip[] {
  const at = tUs + EDGE_TOLERANCE_US;
  const out = new Map<string, WantedClip>();
  const add = (clip: Clip, state: WantedClip['state'], visual: boolean, audible: boolean): void => {
    if (idx.assetById.get(clip.assetId)?.kind === 'image') return; // a picture is drawn from its still (image-stills.ts), never from a `<video>` element
    const url = mediaUrl(derived, clip.assetId);
    if (!url) return;
    const prev = out.get(clip.id);
    if (prev) {
      prev.visual ||= visual;
      prev.audible ||= audible;
    } else out.set(clip.id, { clip, trackId: clip.trackId, url, state, visual, audible });
  };
  const active = activeAt(idx, tUs);
  for (const lane of active.video) for (const c of lane.clips) add(c, 'active', true, isAudible(idx, c));
  for (const c of active.audio) add(c, 'active', idx.videoLanes.some((l) => l.track.id === c.trackId), true);
  for (const track of idx.project.tracks) {
    if (track.kind !== 'video' && track.kind !== 'audio') continue;
    const upcoming = startingBetween(idx.clipsByTrack.get(track.id) ?? [], at, tUs + PREROLL_US);
    for (const c of upcoming) {
      const visual = track.kind === 'video' && !track.hidden;
      const audible = isAudible(idx, c);
      if (visual || audible) add(c, 'upcoming', visual, audible);
    }
  }
  return [...out.values()];
}

/** Upper bound of live `<video>` elements: two per video track (clip + preroll or crossfade partner) plus one per audio track. */
export function maxPoolElements(p: ProjectV1): number {
  let n = 0;
  for (const t of p.tracks) n += t.kind === 'video' ? 2 : t.kind === 'audio' ? 1 : 0;
  return n;
}
