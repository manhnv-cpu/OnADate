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
import { buildLayers, wantedLayerIds } from './layers';
import { overlayBitmapsAt } from './passes/overlay-pass';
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
}

export function createFrameRenderer({ canvas, pool, audio, gl }: FrameRendererDeps) {
  let scene: Scene | null = null;
  let lastActive: Active = new Map();
  return {
    isLost: (): boolean => gl.isLost(),
    setScene(next: Scene | null): void {
      scene = next;
    },
    /** Pool + audio gains for time `t`. Returns the elements on screen/audible and the seeks still in flight. */
    sync(t: number, playing: boolean): { active: Active; pending: Promise<boolean>[] } {
      if (!scene) return { active: new Map(), pending: [] };
      const wanted = wantedClips(scene.idx, scene.derived, t);
      const res = pool.sync(wanted, { tUs: t, playing, fps: scene.fps, maxElements: scene.maxElements });
      for (const w of wanted) {
        const entry = res.active.get(w.clip.id);
        if (entry) audio.setGain(entry.el, w.audible ? clipGainAt(scene.project, w.clip, t) : 0);
      }
      lastActive = res.active;
      return res;
    },
    /** Draws onto the canvas. */
    async draw(t: number, active: Active): Promise<DrawOutcome> {
      if (!scene) return { fresh: [], wanted: [] };
      const wanted = wantedLayerIds(scene.idx, t);
      if (gl.isLost()) return { fresh: [], wanted };
      const layers = buildLayers(scene.project, scene.idx, t, active);
      const overlays = await overlayBitmapsAt(scene.project, scene.idx, t, { width: canvas.width, height: canvas.height });
      return { fresh: gl.render(layers, overlays).fresh, wanted };
    },
    /** PNG of the frame most recently synced, at width x height (the preset size, not the canvas size). */
    async capture(t: number, width: number, height: number): Promise<string> {
      if (!scene) throw new Error('PREVIEW_NO_PROJECT');
      const overlays = await overlayBitmapsAt(scene.project, scene.idx, t, { width, height });
      return gl.renderToDataUrl(buildLayers(scene.project, scene.idx, t, lastActive), overlays, width, height);
    },
  };
}
