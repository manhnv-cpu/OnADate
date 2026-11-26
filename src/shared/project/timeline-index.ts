// In-memory lookup structures derived from a project (database/INDEX_STRATEGY.md). Never persisted; rebuilt on open and
// after edits. Lanes are arrays sorted by start with a prefix-max of end times, so "what is active at t" is a binary search.
import type { Clip, MediaAsset, ProjectV1, SubtitleCue, TextOverlay, Track, Transition } from './project-types';

export const clipDurationUs = (c: Clip): number => c.sourceOutUs - c.sourceInUs;
export const clipEndUs = (c: Clip): number => c.timelineStartUs + clipDurationUs(c);

interface Lane<T> {
  items: T[];
  starts: number[];
  maxEnd: number[]; // maxEnd[i] = max end of items[0..i]
  endOf: (item: T) => number;
}

function buildLane<T>(items: T[], startOf: (i: T) => number, endOf: (i: T) => number): Lane<T> {
  const sorted = [...items].sort((a, b) => startOf(a) - startOf(b));
  const starts = sorted.map(startOf);
  const maxEnd: number[] = [];
  let running = -Infinity;
  for (const item of sorted) {
    running = Math.max(running, endOf(item));
    maxEnd.push(running);
  }
  return { items: sorted, starts, maxEnd, endOf };
}

/** Items with start <= t < end, in start order. O(log n + k). */
function laneAt<T>(lane: Lane<T>, t: number): T[] {
  let lo = 0;
  let hi = lane.starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((lane.starts[mid] ?? Infinity) <= t) lo = mid + 1;
    else hi = mid;
  }
  const found: T[] = [];
  for (let i = lo - 1; i >= 0 && (lane.maxEnd[i] ?? -Infinity) > t; i--) {
    const item = lane.items[i];
    if (item !== undefined && lane.endOf(item) > t) found.push(item);
  }
  return found.reverse();
}

export interface TimelineIndex {
  project: ProjectV1;
  assetById: Map<string, MediaAsset>;
  trackById: Map<string, Track>;
  clipById: Map<string, Clip>;
  transitionById: Map<string, Transition>;
  textById: Map<string, TextOverlay>;
  cueById: Map<string, SubtitleCue>;
  clipsByTrack: Map<string, Clip[]>; // sorted by timelineStartUs
  transitionsByClip: Map<string, Transition[]>;
  clipsByAsset: Map<string, string[]>;
  videoLanes: { track: Track; lane: Lane<Clip> }[]; // visible video tracks, low -> high order
  audioLane: Lane<Clip>;
  textLane: Lane<TextOverlay>;
  subtitleLane: Lane<SubtitleCue>;
}

export interface ActiveItems {
  video: { trackId: string; clips: Clip[] }[]; // low -> high order (last is drawn on top)
  audio: Clip[];
  text: TextOverlay[];
  subtitle: SubtitleCue | null;
}

const byId = <T extends { id: string }>(items: T[]): Map<string, T> => new Map(items.map((i) => [i.id, i]));

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function buildTimelineIndex(p: ProjectV1): TimelineIndex {
  const trackById = byId(p.tracks);
  const assetById = byId(p.assets);
  const clipsByTrack = new Map<string, Clip[]>();
  const clipsByAsset = new Map<string, string[]>();
  for (const c of p.clips) {
    pushTo(clipsByTrack, c.trackId, c);
    pushTo(clipsByAsset, c.assetId, c.id);
  }
  for (const list of clipsByTrack.values()) list.sort((a, b) => a.timelineStartUs - b.timelineStartUs);

  const transitionsByClip = new Map<string, Transition[]>();
  for (const t of p.transitions) {
    if (t.fromClipId) pushTo(transitionsByClip, t.fromClipId, t);
    if (t.toClipId) pushTo(transitionsByClip, t.toClipId, t);
  }

  const visible = (trackId: string): Track | undefined => {
    const t = trackById.get(trackId);
    return t && !t.hidden ? t : undefined;
  };
  const videoLanes = p.tracks
    .filter((t) => t.kind === 'video' && !t.hidden)
    .sort((a, b) => a.order - b.order)
    .map((track) => ({ track, lane: buildLane(clipsByTrack.get(track.id) ?? [], (c) => c.timelineStartUs, clipEndUs) }));

  const audible = p.clips.filter((c) => {
    const track = trackById.get(c.trackId);
    if (!track || track.muted) return false;
    if (track.kind === 'audio') return true;
    return track.kind === 'video' && c.audioEnabled && assetById.get(c.assetId)?.probe.hasAudio === true;
  });

  return {
    project: p,
    assetById,
    trackById,
    clipById: byId(p.clips),
    transitionById: byId(p.transitions),
    textById: byId(p.textOverlays),
    cueById: byId(p.subtitleCues),
    clipsByTrack,
    transitionsByClip,
    clipsByAsset,
    videoLanes,
    audioLane: buildLane(audible, (c) => c.timelineStartUs, clipEndUs),
    textLane: buildLane(p.textOverlays.filter((o) => visible(o.trackId)?.kind === 'text'), (o) => o.timelineStartUs, (o) => o.timelineStartUs + o.durationUs),
    subtitleLane: buildLane(p.subtitleCues.filter((c) => visible(c.trackId)?.kind === 'subtitle'), (c) => c.startUs, (c) => c.endUs),
  };
}

export function activeItemsAt(idx: TimelineIndex, tUs: number): ActiveItems {
  const video = idx.videoLanes
    .map(({ track, lane }) => ({ trackId: track.id, clips: laneAt(lane, tUs) }))
    .filter((v) => v.clips.length > 0);
  const text = laneAt(idx.textLane, tUs).sort(
    (a, b) => (idx.trackById.get(a.trackId)?.order ?? 0) - (idx.trackById.get(b.trackId)?.order ?? 0),
  );
  const cues = laneAt(idx.subtitleLane, tUs);
  return { video, audio: laneAt(idx.audioLane, tUs), text, subtitle: cues[cues.length - 1] ?? null };
}

/**
 * End of the picture: the latest end among video clips, text overlays and subtitle cues. Audio clips only count when
 * nothing visual exists, so music longer than the video is cut (FR-019).
 */
export function timelineDurationUs(p: ProjectV1): number {
  const kindOf = new Map(p.tracks.map((t) => [t.id, t.kind]));
  let visual = 0;
  let audioOnly = 0;
  for (const c of p.clips) {
    const end = clipEndUs(c);
    const kind = kindOf.get(c.trackId);
    if (kind === 'video') visual = Math.max(visual, end);
    else if (kind === 'audio') audioOnly = Math.max(audioOnly, end);
  }
  for (const o of p.textOverlays) visual = Math.max(visual, o.timelineStartUs + o.durationUs);
  for (const c of p.subtitleCues) visual = Math.max(visual, c.endUs);
  return visual > 0 ? visual : audioOnly;
}
