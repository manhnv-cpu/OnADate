// What each MediaAsset kind means for the timeline (T-111, plan decision D-d). An image is a picture whose source never ends:
// its probe says MAX_TIMELINE_US, so trimming, SOURCE_RANGE_INVALID and the export's source window need no image branch; the
// export loops the one picture for the clip's length and ignores the source in/out.
import { frameToUs } from '../time';
import type { Fps } from '../time';
import { MAX_TIMELINE_US } from './project-types';
import type { MediaAsset } from './project-types';

/** probe.durationUs of every image asset. */
export const IMAGE_SOURCE_DURATION_US = MAX_TIMELINE_US;
/** Length an image clip gets when it is placed (FR-005), before the user trims or extends it. */
export const DEFAULT_IMAGE_CLIP_US = 3_000_000;

/** Video and image assets give pictures (video tracks); audio assets do not. */
export function isVisualAsset(a: Pick<MediaAsset, 'kind'>): boolean {
  return a.kind === 'video' || a.kind === 'image';
}

/** Whole frames of `durationUs`: the partial tail frame is dropped so a clip's end stays on the frame grid (shorter than one frame: kept). */
function wholeFramesUs(durationUs: number, fps: Fps): number {
  const whole = frameToUs(Math.floor((durationUs * fps) / 1_000_000), fps);
  return whole > 0 && whole <= durationUs ? whole : durationUs;
}

/** Length of a clip placed from `asset`: 3 s on the frame grid for an image, the whole frames of the source otherwise. */
export function placedLengthUs(asset: Pick<MediaAsset, 'kind' | 'probe'>, fps: Fps): number {
  return asset.kind === 'image' ? wholeFramesUs(DEFAULT_IMAGE_CLIP_US, fps) : wholeFramesUs(asset.probe.durationUs, fps);
}
