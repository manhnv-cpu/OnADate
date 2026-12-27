// Still pictures in the preview (T-111 phase 05). An image clip is drawn from ONE still of the picture, decoded by main through the
// export's own chain at the project size (media:stillFrame, 09a path), during playback too: a static picture needs one decode per
// clip and size, so preview = export by construction and image clips never enter the `<video>` pool.
//  - sourceUs is always 0: stillKey includes it, so any other value would miss the cache on every frame of the clip;
//  - the pictures have their own cache (cap 6, no debounce), so a photo dump does not evict the paused video stills (cap 4);
//  - the pictures of the clips that start within 2 s are fetched ahead, so a cut to the next picture finds it ready.
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';
import { EDGE_TOLERANCE_US } from './frame-plan';
import { stillRequestsAt } from './layers';
import { STILL_CACHE_CAP, STILL_DEBOUNCE_MS, createStillFrames } from './still-frames';
import type { FetchStill, StillFrames, StillRequest } from './still-frames';

/** Pictures alive in the renderer: 6 x (1080x1920 RGBA = 8.3 MB). */
export const IMAGE_STILL_CACHE_CAP = 6;
/** A picture is fetched this long before its clip starts. */
export const IMAGE_LOOKAHEAD_US = 2_000_000;
/** At most this many pictures ahead, so the lookahead never pushes the pictures on screen out of the cache. */
const LOOKAHEAD_MAX = 3;

export interface ImageWant {
  clipId: string;
  req: StillRequest;
}

const requestOf = (project: ProjectV1, asset: StillRequest['asset'], width: number, height: number): StillRequest => ({ asset, sourceUs: 0, fps: project.settings.fps, width, height });

/** The picture of every image clip on screen at `tUs` (visible video tracks, edge tolerance included). */
export function imageWantsAt(project: ProjectV1, idx: TimelineIndex, tUs: number, width: number, height: number): ImageWant[] {
  return stillRequestsAt(project, idx, tUs, width, height).filter((w) => w.req.asset.kind === 'image');
}

/** The pictures of the image clips that start in (tUs, tUs + 2 s] on visible video tracks, nearest first, one request per picture. */
export function imageLookaheadAt(project: ProjectV1, idx: TimelineIndex, tUs: number, width: number, height: number): StillRequest[] {
  const from = tUs + EDGE_TOLERANCE_US;
  const to = tUs + IMAGE_LOOKAHEAD_US;
  const starting: { startUs: number; req: StillRequest }[] = [];
  for (const track of project.tracks) {
    if (track.kind !== 'video' || track.hidden) continue;
    for (const clip of idx.clipsByTrack.get(track.id) ?? []) {
      if (clip.timelineStartUs > to) break; // sorted by start
      const asset = idx.assetById.get(clip.assetId);
      if (clip.timelineStartUs > from && asset?.kind === 'image') starting.push({ startUs: clip.timelineStartUs, req: requestOf(project, asset, width, height) });
    }
  }
  starting.sort((a, b) => a.startUs - b.startUs);
  const unique = new Map(starting.map((s) => [`${s.req.asset.id}|${s.req.width}x${s.req.height}`, s.req] as const));
  return [...unique.values()].slice(0, LOOKAHEAD_MAX);
}

export interface ImageStills extends StillFrames {
  /**
   * The pictures for the position on screen. While one of `current` is missing only `current` is fetched (so `onReady` fires as soon as
   * the picture on screen is there); once they are all cached the `ahead` pictures follow, with `current` protected from eviction.
   */
  follow(current: ImageWant[], ahead: StillRequest[], onReady: () => void): void;
}

export function createImageStills(d: { fetch: FetchStill }): ImageStills {
  const frames = createStillFrames({ fetch: d.fetch, debounceMs: 0, cap: IMAGE_STILL_CACHE_CAP });
  return {
    ...frames,
    follow(current, ahead, onReady) {
      const now = current.map((w) => w.req);
      const missing = now.some((r) => frames.get(r) === undefined);
      frames.want(missing ? now : [...now, ...ahead], onReady);
    },
  };
}

/**
 * Main runs ONE ffmpeg for stills and cancels it when a newer request arrives. The video stills and the pictures are fetched by two
 * independent caches, so without this a paused position with both kinds on screen would cancel the picture's decode when the video
 * still's debounce ends (and the picture would never be retried). A fetch of one kind waits for the fetches of the other kind that are
 * already in flight; fetches of the same kind are not held back, so the "newer request replaces the older" behaviour stays as it was.
 * `dispose()` ends the gate: a request that is waiting (or arrives later) is refused with PREVIEW_DISPOSED and never reaches main, where it
 * would cancel the decode of the engine that replaced this one (project switch).
 */
export function gateStillFetches(fetch: FetchStill): { video: FetchStill; image: FetchStill; dispose(): void } {
  type Kind = 'video' | 'image';
  const running: Record<Kind, Set<Promise<unknown>>> = { video: new Set(), image: new Set() };
  let disposed = false;
  const gated =
    (kind: Kind, other: Kind): FetchStill =>
    async (req) => {
      while (running[other].size > 0 && !disposed) await Promise.allSettled([...running[other]]);
      if (disposed) throw new Error('PREVIEW_DISPOSED');
      const call: Promise<ImageBitmap> = fetch(req).finally(() => running[kind].delete(call));
      running[kind].add(call);
      return call;
    };
  return {
    video: gated('video', 'image'),
    image: gated('image', 'video'),
    dispose: () => void (disposed = true),
  };
}

/** The two still caches of one preview engine (paused video stills, pictures) behind one gate, and the one call that ends all of it. */
export function createPreviewStills(fetch: FetchStill): { stills: StillFrames; images: ImageStills; dispose(): void } {
  const gate = gateStillFetches(fetch);
  const stills = createStillFrames({ fetch: gate.video, debounceMs: STILL_DEBOUNCE_MS, cap: STILL_CACHE_CAP });
  const images = createImageStills({ fetch: gate.image });
  return {
    stills,
    images,
    dispose() {
      gate.dispose(); // first: nothing that waits may reach main once the caches are closed
      stills.dispose();
      images.dispose();
    },
  };
}
