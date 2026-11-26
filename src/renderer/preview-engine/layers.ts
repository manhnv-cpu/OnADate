// Turns "which clips are on screen at t" plus the pool's elements into the layers the compositor draws, bottom to top.
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';
import { activeVideoAt } from './frame-plan';
import type { GlLayer } from './gl-compositor';
import { colorAdjustUniforms } from './passes/color-adjust-pass';
import { transitionStateAt } from './passes/transition-pass';
import type { PoolEntry } from './video-pool';

/** HAVE_CURRENT_DATA: a frame exists to draw. */
const HAVE_CURRENT_DATA = 2;

/**
 * A frame can be drawn when the element has current data, or when requestVideoFrameCallback already presented one: right
 * after a seek Chromium can still report seeking=true and readyState=1 although the sought frame was delivered (e2e flake
 * hunt, P07). A size is needed either way (the fit rectangle).
 */
export function isDrawable(el: { readyState: number; videoWidth: number }, framesPresented: number): boolean {
  return el.videoWidth > 0 && (el.readyState >= HAVE_CURRENT_DATA || framesPresented > 0);
}

/** Timeline time of the frame the decoder presented (its mediaTime in the proxy); `fallbackUs` when no callback reported one yet. */
export function contentTimelineUs(clip: { timelineStartUs: number; sourceInUs: number }, mediaTimeUs: number, fallbackUs: number): number {
  return mediaTimeUs >= 0 ? clip.timelineStartUs + (mediaTimeUs - clip.sourceInUs) : fallbackUs;
}

/** Every video clip the timeline puts on screen at `tUs` (visible tracks, edge tolerance included), drawable or not. */
export function wantedLayerIds(idx: TimelineIndex, tUs: number): string[] {
  return activeVideoAt(idx, tUs).flatMap((lane) => lane.clips.map((clip) => clip.id));
}

export function buildLayers(project: ProjectV1, idx: TimelineIndex, tUs: number, active: ReadonlyMap<string, PoolEntry<HTMLVideoElement>>): GlLayer[] {
  const layers: GlLayer[] = [];
  for (const lane of activeVideoAt(idx, tUs)) {
    for (const clip of lane.clips) {
      const entry = active.get(clip.id);
      if (!entry || !isDrawable(entry.el, entry.frames)) continue;
      const { opacity, blackMix } = transitionStateAt(project, idx, clip, tUs);
      layers.push({ clipId: clip.id, el: entry.el, frameId: entry.frames, contentUs: contentTimelineUs(clip, entry.mediaTimeUs, tUs), opacity, blackMix, bcs: colorAdjustUniforms(clip.effects) });
    }
  }
  return layers;
}
