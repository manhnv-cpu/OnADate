// One frame of the preview: resolve the wanted clips, let the pool seek/play them, set the audio gains, build the layers and
// draw them. Knows nothing about time passing; the engine decides when to call it.
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';
import type { Fps } from '@shared/time';
import type { DerivedInfo } from '../state/derived-store';
import type { AudioEngine } from './audio-engine';
import { clipGainAt } from './audio/audio-gain-plan';
import { wantedClips } from './frame-plan';
import type { FreshFrame } from './frame-stats';
import type { GlCompositor } from './gl-compositor';
import { imageLookaheadAt } from './image-stills';
import type { ImageStills } from './image-stills';
import { buildLayers, stillRequestsAt, wantedLayerIds } from './layers';
import type { LayerStills } from './layers';
import { captureOverlayBitmapsAt, overlayBitmapsAt } from './passes/overlay-pass';
import type { StillFrames, StillRequest } from './still-frames';
import type { VideoPool, PoolEntry } from './video-pool';

/**
 * What a draw did, for the frame statistics: the clips that got a new frame, and every video clip that is WANTED at t (drawable
 * or not). A wanted clip without an element or without data is a stall; only an empty `wanted` is a gap with nothing to drop.
 */
export interface DrawOutcome {
  fresh: FreshFrame[];
  wanted: string[];
}
export type Active = Map<string, PoolEntry<HTMLVideoElement>>;
export interface Scene {
  project: ProjectV1;
  idx: TimelineIndex;
  derived: ReadonlyMap<string, DerivedInfo>;
  fps: Fps;
  maxElements: number;
}
export interface FrameRendererDeps {
  canvas: HTMLCanvasElement;
  pool: VideoPool<HTMLVideoElement>;
  audio: AudioEngine;
  gl: GlCompositor;
  /** Phase 09a. Absent = proxy-only preview and proxy-quality captures, exactly as before. */
  stills?: StillFrames;
  /** T-111: the pictures of image clips (own cache, drawn while playing too). Absent = image clips are not drawn. */
  images?: ImageStills;
  /** A still arrived for the position on screen: the engine redraws it (when not playing). */
  onStillReady?(): void;
}

export function createFrameRenderer({ canvas, pool, audio, gl, stills, images, onStillReady }: FrameRendererDeps) {
  let scene: Scene | null = null;
  let lastActive: Active = new Map();
  let hasPictures = false; // does the scene have an image asset: a project without one never runs the picture path (60 Hz hot path)
  let following = false; // what the last sync() was told (playing or paused): the stills follow the same switch as the pool

  const isImage = (w: { req: StillRequest }): boolean => w.req.asset.kind === 'image';
  const stillsOf = (wants: { clipId: string; req: StillRequest }[], only: boolean): LayerStills | undefined => {
    if (!stills && !images) return undefined;
    const byClip = new Map(wants.map((w) => [w.clipId, w.req]));
    return {
      only,
      of: (clipId) => {
        const req = byClip.get(clipId);
        return req ? (req.asset.kind === 'image' ? images : stills)?.get(req) : undefined;
      },
    };
  };

  return {
    isLost: (): boolean => gl.isLost(),
    setScene(next: Scene | null): void {
      scene = next;
      hasPictures = next?.project.assets.some((a) => a.kind === 'image') ?? false;
      if (!hasPictures) images?.cancel(); // the last picture was deleted: drop what was waiting for it
    },
    /** Pool + audio gains for time `t`. Returns the elements on screen/audible and the seeks still in flight. */
    sync(t: number, playing: boolean): { active: Active; pending: Promise<boolean>[] } {
      if (!scene) return { active: new Map(), pending: [] };
      if (playing && !following) stills?.cancel(); // F3: pressing play drops the stills still waiting
      following = playing;
      const wanted = wantedClips(scene.idx, scene.derived, t);
      const res = pool.sync(wanted, { tUs: t, playing, fps: scene.fps, maxElements: scene.maxElements });
      for (const w of wanted) {
        const entry = res.active.get(w.clip.id);
        if (entry) audio.setGain(entry.el, w.audible ? clipGainAt(scene.project, w.clip, t) : 0);
      }
      lastActive = res.active;
      return res;
    },
    /**
     * Draws onto the canvas. Paused: a cached still replaces the proxy picture, a missing one is requested (after the debounce). An image
     * clip is always drawn from its still, playing or paused (it has no proxy); a layer that is drawn counts as fresh, because a picture
     * never "uploads a new frame" and would otherwise look like a drop in every slot.
     */
    async draw(t: number, active: Active): Promise<DrawOutcome> {
      if (!scene) return { fresh: [], wanted: [] };
      const wanted = wantedLayerIds(scene.idx, t);
      if (gl.isLost()) return { fresh: [], wanted };
      const { project, idx } = scene;
      const { width, height } = project.settings;
      const all = stills || images ? stillRequestsAt(project, idx, t, width, height) : [];
      const videoWants = stills && !following ? all.filter((w) => !isImage(w)) : [];
      const imageWants = images && hasPictures ? all.filter(isImage) : [];
      const layers = buildLayers(project, idx, t, active, stillsOf([...videoWants, ...imageWants], false));
      if (stills && !following) stills.want(videoWants.map((w) => w.req), () => onStillReady?.());
      if (images && hasPictures) images.follow(imageWants, imageLookaheadAt(project, idx, t, width, height), () => onStillReady?.());
      const overlays = await overlayBitmapsAt(project, idx, t, { width: canvas.width, height: canvas.height });
      const fresh = gl.render(layers, overlays).fresh;
      const pictures = new Set(imageWants.map((w) => w.clipId));
      for (const l of layers) if (l.still && pictures.has(l.clipId)) fresh.push({ clipId: l.clipId, contentUs: l.contentUs });
      return { fresh, wanted };
    },
    /**
     * PNG of the frame most recently synced, at width x height (the preset size, not the canvas size). With stills every layer is
     * decoded from the original at that size; one that cannot be is an error (PREVIEW_STILL_FAILED), never a proxy picture (R-001).
     * The text bitmaps are the capture's own (ADR-005, review 09a Low 2): the on-screen draws share a small cache that closes what it
     * evicts, and a closed bitmap would be skipped without a word, so a PNG would lose its text. One that is closed right before the
     * draw is an error (PREVIEW_OVERLAY_LOST); all are closed here, whatever happens.
     */
    async capture(t: number, width: number, height: number): Promise<string> {
      if (!scene) throw new Error('PREVIEW_NO_PROJECT');
      const { project, idx } = scene;
      const wants = stills ? stillRequestsAt(project, idx, t, width, height).filter((w) => !isImage(w) || images !== undefined) : [];
      // The slow part first: from `ensure` to the draw nothing may yield, or another capture's decodes could evict (and close) a picture
      // this one just secured and the PNG would silently lack a layer (review M4).
      const overlays = await captureOverlayBitmapsAt(project, idx, t, { width, height });
      try {
        const pictures = wants.filter(isImage).map((w) => w.req);
        if (images && pictures.length > 0) await images.ensure(pictures); // own cache: cannot evict a video still of this capture; skipped (no extra yield) without pictures
        await stills?.ensure(wants.filter((w) => !isImage(w)).map((w) => w.req));
        if (stills && wants.some((w) => !(isImage(w) ? images : stills)?.get(w.req))) throw new Error('PREVIEW_STILL_FAILED'); // F1: a layer is never left out
        if (overlays.some((o) => o.bitmap.width === 0 || o.bitmap.height === 0)) throw new Error('PREVIEW_OVERLAY_LOST'); // closed by someone else
        return gl.renderToDataUrl(buildLayers(project, idx, t, lastActive, stillsOf(wants, true)), overlays, width, height);
      } finally {
        for (const o of overlays) o.bitmap.close();
      }
    },
  };
}
