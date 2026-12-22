// Turns "which clips are on screen at t" plus the pool's elements into the layers the compositor draws, bottom to top.
import { stillSourceUs } from '@shared/export-compiler/still-frame-pass';
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';
import { usToFrame } from '@shared/time';
import { activeVideoAt } from './frame-plan';
import type { GlLayer } from './gl-compositor';
import { colorAdjustUniforms } from './passes/color-adjust-pass';
import { transitionStateAt } from './passes/transition-pass';
import type { StillRequest } from './still-frames';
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

/**
 * The still frame of every video clip on screen at `tUs`, at width x height: the source time is the one the export gives that
 * timeline frame (stillSourceUs). A clip that does not show that frame (edge tolerance) gets none: the export would not draw it.
 * An image clip is one picture for its whole length, so its source time is always 0 (the cache key includes it).
 */
export function stillRequestsAt(project: ProjectV1, idx: TimelineIndex, tUs: number, width: number, height: number): { clipId: string; req: StillRequest }[] {
  const fps = project.settings.fps;
  const frame = usToFrame(tUs, fps);
  const out: { clipId: string; req: StillRequest }[] = [];
  for (const lane of activeVideoAt(idx, tUs)) {
    for (const clip of lane.clips) {
      const asset = idx.assetById.get(clip.assetId);
      // the very end of the timeline rounds to the frame AFTER the last one: the last frame of the clip is the one shown there
      const sourceUs = stillSourceUs(clip, frame, fps) ?? stillSourceUs(clip, frame - 1, fps);
      if (asset && sourceUs !== null) out.push({ clipId: clip.id, req: { asset, sourceUs: asset.kind === 'image' ? 0 : sourceUs, fps, width, height } });
    }
  }
  return out;
}

export interface LayerStills {
  /** The decoded still of a clip, if there is one. */
  of(clipId: string): ImageBitmap | undefined;
  /** Capture: a clip without a still is not drawn at all (never its proxy). */
  only?: boolean;
}

export function buildLayers(project: ProjectV1, idx: TimelineIndex, tUs: number, active: ReadonlyMap<string, PoolEntry<HTMLVideoElement>>, stills?: LayerStills): GlLayer[] {
  const layers: GlLayer[] = [];
  for (const lane of activeVideoAt(idx, tUs)) {
    for (const clip of lane.clips) {
      const still = stills?.of(clip.id);
      const entry = active.get(clip.id);
      const proxy = !still && !stills?.only && entry && isDrawable(entry.el, entry.frames) ? entry : null;
      if (!still && !proxy) continue;
      const { opacity, blackMix } = transitionStateAt(project, idx, clip, tUs);
      const bcs = colorAdjustUniforms(clip.effects);
      if (still) layers.push({ clipId: clip.id, still, frameId: 0, contentUs: tUs, opacity, blackMix, bcs });
      else if (proxy) layers.push({ clipId: clip.id, el: proxy.el, frameId: proxy.frames, contentUs: contentTimelineUs(clip, proxy.mediaTimeUs, tUs), opacity, blackMix, bcs });
    }
  }
  return layers;
}
