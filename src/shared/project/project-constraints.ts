// Cross-entity rules of database/DATABASE_DESIGN.md "Constraints". The JSON schema checks shape; this checks meaning.
// On open a violation => PROJECT_SCHEMA_INVALID; on edit the store rejects the command (VALIDATION_ERROR).
import { MAX_TIMELINE_US } from './project-types';
import type { Clip, ProjectV1, Track, TrackKind, Transition } from './project-types';
import { clipDurationUs, clipEndUs, timelineDurationUs } from './timeline-index';

export type ConstraintCode =
  | 'REF_MISSING'
  | 'CLIP_OVERLAP'
  | 'SOURCE_RANGE_INVALID'
  | 'TRANSITION_TOO_LONG'
  | 'FADE_TOO_LONG'
  | 'TIMELINE_TOO_LONG'
  | 'ZERO_LENGTH';
export type ConstraintViolation = { code: ConstraintCode; entityId: string; message: string };

export function checkProjectConstraints(p: ProjectV1): ConstraintViolation[] {
  const out: ConstraintViolation[] = [];
  const add = (code: ConstraintCode, entityId: string, message: string): void => void out.push({ code, entityId, message });
  const tracks = new Map(p.tracks.map((t) => [t.id, t]));
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  const clips = new Map(p.clips.map((c) => [c.id, c]));
  const trackOfKind = (id: string, ...kinds: TrackKind[]): Track | undefined => {
    const t = tracks.get(id);
    return t && kinds.includes(t.kind) ? t : undefined;
  };

  for (const c of p.clips) checkClip(c);
  for (const t of p.transitions) checkTransition(t);
  checkOverlaps();
  for (const o of p.textOverlays) {
    if (!trackOfKind(o.trackId, 'text')) add('REF_MISSING', o.id, `text overlay ${o.id}: track is missing or not a text track`);
    if (o.durationUs <= 0) add('ZERO_LENGTH', o.id, `text overlay ${o.id} has no duration`);
  }
  for (const cue of p.subtitleCues) {
    if (!trackOfKind(cue.trackId, 'subtitle')) add('REF_MISSING', cue.id, `cue ${cue.id}: track is missing or not a subtitle track`);
    if (cue.endUs <= cue.startUs) add('ZERO_LENGTH', cue.id, `cue ${cue.id} ends at or before its start`);
  }
  if (timelineDurationUs(p) > MAX_TIMELINE_US) add('TIMELINE_TOO_LONG', p.id, 'timeline is longer than 60 minutes');
  return out;

  function checkClip(c: Clip): void {
    const track = trackOfKind(c.trackId, 'video', 'audio');
    const asset = assets.get(c.assetId);
    if (!track) add('REF_MISSING', c.id, `clip ${c.id}: track is missing or not a video/audio track`);
    if (!asset) add('REF_MISSING', c.id, `clip ${c.id}: asset ${c.assetId} is missing`);
    else if (track?.kind === 'video' && asset.kind === 'audio') add('REF_MISSING', c.id, `clip ${c.id}: audio asset on a video track`);
    else if (track?.kind === 'audio' && asset.kind === 'image') add('REF_MISSING', c.id, `clip ${c.id}: image asset on an audio track`);
    const duration = clipDurationUs(c);
    if (duration === 0) add('ZERO_LENGTH', c.id, `clip ${c.id} has no duration`);
    else if (c.sourceInUs < 0 || duration < 0 || (asset !== undefined && c.sourceOutUs > asset.probe.durationUs)) {
      add('SOURCE_RANGE_INVALID', c.id, `clip ${c.id}: source range ${c.sourceInUs}..${c.sourceOutUs} is outside the asset`);
    }
    if (duration > 0 && c.fadeInUs + c.fadeOutUs > duration) add('FADE_TOO_LONG', c.id, `clip ${c.id}: fade in + fade out exceed the clip length`);
  }

  function checkTransition(t: Transition): void {
    if (!trackOfKind(t.trackId, 'video')) add('REF_MISSING', t.id, `transition ${t.id}: track is missing or not a video track`);
    const from = t.fromClipId ? clips.get(t.fromClipId) : undefined;
    const to = t.toClipId ? clips.get(t.toClipId) : undefined;
    const needsFrom = t.kind !== 'fadeFromBlack';
    const needsTo = t.kind !== 'fadeToBlack';
    if ((needsFrom && (!from || from.trackId !== t.trackId)) || (needsTo && (!to || to.trackId !== t.trackId))) {
      add('REF_MISSING', t.id, `transition ${t.id}: referenced clip is missing or on another track`);
      return;
    }
    if (t.durationUs <= 0) return add('ZERO_LENGTH', t.id, `transition ${t.id} has no duration`);
    const fadeTarget = needsFrom ? from : to; // a fade-to/from-black references exactly one clip
    const limit = t.kind === 'crossfade' && from && to ? Math.min(clipDurationUs(from), clipDurationUs(to)) / 2 : fadeTarget ? clipDurationUs(fadeTarget) : Infinity;
    if (t.durationUs > limit) add('TRANSITION_TOO_LONG', t.id, `transition ${t.id}: ${t.durationUs} us exceeds the allowed ${limit} us`);
  }

  function checkOverlaps(): void {
    const crossfades = new Map<string, number>();
    for (const t of p.transitions) if (t.kind === 'crossfade' && t.fromClipId && t.toClipId) crossfades.set(`${t.fromClipId}>${t.toClipId}`, t.durationUs);
    const lanes = new Map<string, Clip[]>();
    for (const c of p.clips) lanes.set(c.trackId, [...(lanes.get(c.trackId) ?? []), c]);
    for (const lane of lanes.values()) {
      lane.sort((a, b) => a.timelineStartUs - b.timelineStartUs);
      let endBeforePrev = -Infinity; // max end of the clips before `prev`
      for (let i = 1; i < lane.length; i++) {
        const prev = lane[i - 1];
        const cur = lane[i];
        if (!prev || !cur) continue;
        const beforePrev = lane[i - 2];
        if (beforePrev) endBeforePrev = Math.max(endBeforePrev, clipEndUs(beforePrev));
        const overlap = clipEndUs(prev) - cur.timelineStartUs;
        const coveredByCrossfade = crossfades.get(`${prev.id}>${cur.id}`) === overlap;
        if (cur.timelineStartUs < endBeforePrev || (overlap > 0 && !coveredByCrossfade)) {
          add('CLIP_OVERLAP', cur.id, `clip ${cur.id} overlaps another clip on the same track`);
        }
      }
    }
  }
}
