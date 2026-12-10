// Edit commands of FR-024 / FR-025: fade from black, fade to black and crossfade. One EditCommand = one undo step; they only change the
// draft, the store's constraint check (TRANSITION_TOO_LONG, CLIP_OVERLAP, REF_MISSING) refuses what does not fit and leaves the project as it was.
// A crossfade moves the clip it fades into and everything after it on the track so the clips overlap by exactly its duration (D5, D7).
import type { Draft } from 'immer';
import type { Clip, ProjectV1, TransitionKind } from '@shared/project/project-types';
import { clipEndUs } from '@shared/project/timeline-index';
import { activeCrossfadesByTo } from '@shared/transition-geometry';
import { frameToUs, usToFrame } from '@shared/time';
import type { Fps } from '@shared/time';
import type { EditCommand } from '../../state/project-store';

/** Two clips on the frame grid can leave 1 us between them (frameToUs(1) + frameToUs(1) != frameToUs(2)): that still counts as touching. */
const TOUCH_US = 1;

/** The clip that starts where `clipId` ends on its track (within 1 us, not overlapping), if any. */
export function nextAdjacentClip(p: Pick<ProjectV1, 'clips'>, clipId: string): Clip | undefined {
  const from = p.clips.find((c) => c.id === clipId);
  if (!from) return undefined;
  const end = clipEndUs(from);
  return p.clips.find((c) => c.id !== from.id && c.trackId === from.trackId && Math.abs(c.timelineStartUs - end) <= TOUCH_US);
}

/** Whole frames, at least 2 (a 1-frame fade cannot be drawn); 0 stays 0 = off. */
function snapDurationUs(durationUs: number, fps: Fps): number {
  if (!Number.isFinite(durationUs) || durationUs < 0) throw new RangeError('transition duration must be a finite number >= 0');
  return durationUs === 0 ? 0 : frameToUs(Math.max(2, usToFrame(durationUs, fps)), fps);
}

function videoClip(d: Draft<ProjectV1>, clipId: string): Draft<Clip> {
  const clip = d.clips.find((c) => c.id === clipId);
  if (!clip) throw new Error('clip not found');
  if (d.tracks.find((t) => t.id === clip.trackId)?.kind !== 'video') throw new Error('transitions apply only to a clip on a video track');
  return clip;
}

function setCrossfade(d: Draft<ProjectV1>, from: Draft<Clip>, durationUs: number): void {
  const inForce = [...activeCrossfadesByTo(d).values()].find((x) => x.fromClipId === from.id);
  const to = inForce ? d.clips.find((c) => c.id === inForce.toClipId) : nextAdjacentClip(d, from.id);
  d.transitions = d.transitions.filter((t) => !(t.kind === 'crossfade' && t.fromClipId === from.id)); // also drops a stale record
  if (!to && durationUs === 0) return;
  if (!to) throw new Error('no adjacent clip to crossfade into');
  const oldStart = to.timelineStartUs;
  const delta = clipEndUs(from) - durationUs - oldStart;
  for (const c of d.clips) if (c.trackId === to.trackId && c.timelineStartUs >= oldStart) c.timelineStartUs += delta;
  if (durationUs > 0) d.transitions.push({ id: crypto.randomUUID(), trackId: from.trackId, kind: 'crossfade', fromClipId: from.id, toClipId: to.id, durationUs });
}

function setFade(d: Draft<ProjectV1>, clip: Draft<Clip>, kind: 'fadeFromBlack' | 'fadeToBlack', durationUs: number): void {
  const mine = (t: Draft<ProjectV1>['transitions'][number]): boolean => t.kind === kind && (kind === 'fadeFromBlack' ? t.toClipId : t.fromClipId) === clip.id;
  d.transitions = d.transitions.filter((t) => !mine(t));
  if (durationUs === 0) return;
  d.transitions.push({
    id: crypto.randomUUID(),
    trackId: clip.trackId,
    kind,
    fromClipId: kind === 'fadeToBlack' ? clip.id : null,
    toClipId: kind === 'fadeFromBlack' ? clip.id : null,
    durationUs,
  });
}

/**
 * Sets (or with 0 removes) a transition of the clip: `fadeFromBlack` at its start, `fadeToBlack` at its end, or `crossfade` into the next
 * clip of its track (`clipId` is the outgoing clip). One transition per kind per clip; the duration is rounded to whole frames, min 2.
 */
export function setClipTransitionCommand(clipId: string, kind: TransitionKind, durationUs: number): EditCommand {
  return {
    label: kind === 'crossfade' ? 'crossfade' : kind === 'fadeFromBlack' ? 'fade from black' : 'fade to black',
    run(d: Draft<ProjectV1>): void {
      const clip = videoClip(d, clipId);
      const snapped = snapDurationUs(durationUs, d.settings.fps);
      if (kind === 'crossfade') setCrossfade(d, clip, snapped);
      else setFade(d, clip, kind, snapped);
    },
  };
}
