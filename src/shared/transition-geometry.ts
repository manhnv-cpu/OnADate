// P12b (FR-024, FR-025): the geometry of transitions, shared by the export compiler and the preview so both agree (plan P12 D4, D5).
//  - A crossfade is IN FORCE only when the clips overlap by exactly its duration on one track (the store's own rule, D5); anything else
//    is a stale record and both sides cut hard.
//  - A fade of N frames (N >= 2) goes from black at its first frame to full picture at its N-th: factor f/(N-1), and mirrored at the end.
//  - The crossfade shows the incoming clip with weight k/N at frame k of the overlap (what ffmpeg's xfade does).
import { clipEndUs } from './project/timeline-index';
import type { Clip, ProjectV1, Transition } from './project/project-types';
import { usToFrame } from './time';
import type { Fps } from './time';

export interface ActiveCrossfade {
  id: string;
  fromClipId: string;
  toClipId: string;
  durationUs: number;
}

/** D5: a crossfade is in force when its two clips share a track and overlap by exactly its duration (the store's own rule). */
export function crossfadeInForce(t: Transition, from: Clip | undefined, to: Clip | undefined): boolean {
  return t.kind === 'crossfade' && from !== undefined && to !== undefined && from.trackId === to.trackId && clipEndUs(from) - to.timelineStartUs === t.durationUs;
}

/** Crossfades in force, keyed by the clip they fade INTO. */
export function activeCrossfadesByTo(p: Pick<ProjectV1, 'clips' | 'transitions'>): Map<string, ActiveCrossfade> {
  const clips = new Map(p.clips.map((c) => [c.id, c]));
  const active = new Map<string, ActiveCrossfade>();
  for (const t of p.transitions) {
    const from = t.fromClipId ? clips.get(t.fromClipId) : undefined;
    const to = t.toClipId ? clips.get(t.toClipId) : undefined;
    if (from && to && crossfadeInForce(t, from, to)) active.set(to.id, { id: t.id, fromClipId: from.id, toClipId: to.id, durationUs: t.durationUs });
  }
  return active;
}

/** Duration of the clip's fade from / to black, 0 when it has none. A fade from black belongs to the clip it fades INTO, a fade to black to the one it leaves. */
export function fadeDurationUs(transitions: Transition[], clipId: string, kind: 'fadeFromBlack' | 'fadeToBlack'): number {
  const t = transitions.find((x) => x.kind === kind && (kind === 'fadeFromBlack' ? x.toClipId : x.fromClipId) === clipId);
  return t?.durationUs ?? 0;
}

/** Frames a fade covers; below 2 there is no fade to draw (0). */
export function fadeFrames(durationUs: number, fps: Fps): number {
  const n = usToFrame(durationUs, fps);
  return n < 2 ? 0 : n;
}

/** How much of the picture shows at frame `f` of a piece of `frames` frames, 0 (black) .. 1. `inN` / `outN` = 0 for no fade. */
export function blackFactorAtFrame(f: number, frames: number, inN: number, outN: number): number {
  const rise = inN >= 2 ? Math.min(1, f / (inN - 1)) : 1;
  const fall = outN >= 2 ? Math.min(1, (frames - 1 - f) / (outN - 1)) : 1;
  return Math.max(0, Math.min(rise, 1) * Math.min(fall, 1));
}

/** Weight of the incoming clip at `tUs`, clamped to 0..1. */
export function crossfadeWeightAt(tUs: number, toStartUs: number, durationUs: number): number {
  return Math.min(1, Math.max(0, (tUs - toStartUs) / durationUs));
}
