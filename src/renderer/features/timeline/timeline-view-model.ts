// What the timeline draws, derived from the project: tracks grouped like an editor (video, audio, text, subtitle, each by
// `order`) with their items sorted by start. Pure; the components only render it.
import type { ActiveCrossfade } from '@shared/transition-geometry';
import type { Clip, ProjectV1, Track, TrackKind } from '@shared/project/project-types';
import { activeCrossfadesByTo, fadeDurationUs } from '@shared/transition-geometry';
import { itemsByTrack } from './commands/timeline-items';
import type { ItemRef } from './commands/timeline-items';

export const TRACK_HEIGHT_PX: Record<TrackKind, number> = { video: 64, audio: 48, text: 36, subtitle: 36 };
export const HEADER_WIDTH_PX = 160;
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
  /** Fades and crossfade to draw on the clip (P14f), present only when > 0. Video fades come from transitions, audio fades from the clip. */
  videoFadeInUs?: number;
  videoFadeOutUs?: number;
  audioFadeInUs?: number;
  audioFadeOutUs?: number;
  /** This clip is the SECOND of a crossfade in force: the marker sits at its start. */
  crossfadeIn?: { fromClipId: string; durationUs: number };
}
export interface TrackView {
  track: Track;
  items: ItemView[];
}

function addFades(view: ItemView, clip: Clip, kind: TrackKind, p: ProjectV1, crossfade: ActiveCrossfade | undefined): void {
  if (kind === 'video') {
    const fadeIn = fadeDurationUs(p.transitions, clip.id, 'fadeFromBlack');
    const fadeOut = fadeDurationUs(p.transitions, clip.id, 'fadeToBlack');
    if (fadeIn > 0) view.videoFadeInUs = fadeIn;
    if (fadeOut > 0) view.videoFadeOutUs = fadeOut;
  } else if (kind === 'audio') {
    if (clip.fadeInUs > 0) view.audioFadeInUs = clip.fadeInUs;
    if (clip.fadeOutUs > 0) view.audioFadeOutUs = clip.fadeOutUs;
  }
  if (crossfade && kind === 'video') view.crossfadeIn = { fromClipId: crossfade.fromClipId, durationUs: crossfade.durationUs };
}

const baseName = (path: string): string => path.split('/').pop() ?? path;

export function buildTrackViews(p: ProjectV1): TrackView[] {
  const byTrack = itemsByTrack(p);
  const clips = new Map(p.clips.map((c) => [c.id, c]));
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  const texts = new Map(p.textOverlays.map((o) => [o.id, o.text]));
  const cues = new Map(p.subtitleCues.map((c) => [c.id, c.text]));
  const crossfades = activeCrossfadesByTo(p);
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
        if (clip) addFades(view, clip, track.kind, p, crossfades.get(clip.id));
        return view;
      }
      return { ...base, label: (i.ref.kind === 'textOverlay' ? texts.get(i.ref.id) : cues.get(i.ref.id)) ?? '' };
    }),
  }));
}
