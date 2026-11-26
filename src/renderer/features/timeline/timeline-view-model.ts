// What the timeline draws, derived from the project: tracks grouped like an editor (video, audio, text, subtitle, each by
// `order`) with their items sorted by start. Pure; the components only render it.
import type { ProjectV1, Track, TrackKind } from '@shared/project/project-types';
import { itemsByTrack } from './commands/timeline-items';
import type { ItemRef } from './commands/timeline-items';

export const TRACK_HEIGHT_PX: Record<TrackKind, number> = { video: 64, audio: 48, text: 36, subtitle: 36 };
export const HEADER_WIDTH_PX = 148;
export const RULER_HEIGHT_PX = 24;
const KIND_ORDER: TrackKind[] = ['video', 'audio', 'text', 'subtitle'];

export interface ItemView {
  ref: ItemRef;
  trackId: string;
  startUs: number;
  endUs: number;
  label: string;
  /** Clips only. */
  assetId?: string;
  assetDurationUs?: number;
  sourceInUs?: number;
}
export interface TrackView {
  track: Track;
  items: ItemView[];
}

const baseName = (path: string): string => path.split('/').pop() ?? path;

export function buildTrackViews(p: ProjectV1): TrackView[] {
  const byTrack = itemsByTrack(p);
  const clips = new Map(p.clips.map((c) => [c.id, c]));
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  const texts = new Map(p.textOverlays.map((o) => [o.id, o.text]));
  const cues = new Map(p.subtitleCues.map((c) => [c.id, c.text]));
  const tracks = [...p.tracks].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.order - b.order);
  return tracks.map((track) => ({
    track,
    items: (byTrack.get(track.id) ?? []).map((i): ItemView => {
      const base = { ref: i.ref, trackId: i.trackId, startUs: i.startUs, endUs: i.endUs };
      if (i.ref.kind === 'clip') {
        const clip = clips.get(i.ref.id);
        const asset = clip ? assets.get(clip.assetId) : undefined;
        const view: ItemView = { ...base, label: asset ? baseName(asset.originalPath) : '?' };
        if (clip && asset) {
          view.assetId = clip.assetId;
          view.assetDurationUs = asset.probe.durationUs;
          view.sourceInUs = clip.sourceInUs;
        }
        return view;
      }
      return { ...base, label: (i.ref.kind === 'textOverlay' ? texts.get(i.ref.id) : cues.get(i.ref.id)) ?? '' };
    }),
  }));
}
