// Shared harness of the capture tests (phase 09a): a frame renderer over a fake compositor that records what it was asked to draw.
import { vi } from 'vitest';
import { createFrameRenderer } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { Active } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { AudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';
import type { GlCompositor, GlLayer } from '../../../../src/renderer/preview-engine/gl-compositor';
import { createStillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillFrames, StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import type { PoolEntry } from '../../../../src/renderer/preview-engine/video-pool';
import { build } from './frame-plan-fixtures';

export const S = 1_000_000;
export const unused = (): never => {
  throw new Error('not used here');
};
export const proxyEntry = (clipId: string): PoolEntry<HTMLVideoElement> => ({ clipId, el: { readyState: 4, videoWidth: 1280 } as HTMLVideoElement, frames: 3, mediaTimeUs: -1, live: true, url: '', lastSeekMs: 0, inflight: null });
/** A bitmap that reports width 0 once closed, like the real one. */
export const bitmap = () => {
  const b = { width: 1920, height: 1080, close: vi.fn(() => void (b.width = 0)) };
  return b as ImageBitmap & { close: ReturnType<typeof vi.fn> };
};

export interface Setup {
  clipSpecs: [number, number, number, number][];
  tracks?: ('video' | 'audio')[];
  stills: (fetch: (r: StillRequest) => Promise<ImageBitmap>) => StillFrames;
  fetch?: (r: StillRequest) => Promise<ImageBitmap>;
  proxies?: boolean; // every wanted clip gets a drawable proxy element in the pool's answer
}
export function setup(o: Setup) {
  const built = build(o.tracks ?? ['video'], o.clipSpecs);
  const draws: GlLayer[][] = [];
  const captures: { layers: GlLayer[]; stillWidths: (number | undefined)[]; overlayWidths: number[] }[] = [];
  const gl: GlCompositor = {
    render: (layers) => (draws.push(layers), { uploaded: 0, fresh: [] }),
    renderToDataUrl: (layers, overlays) => {
      captures.push({ layers, stillWidths: layers.map((l) => l.still?.width), overlayWidths: overlays.map((o) => o.bitmap.width) }); // read NOW: a bitmap closed later is not the point
      return 'data:image/png;base64,AA==';
    },
    releaseTexture: unused, isLost: () => false, errorCount: () => 0, dispose: unused,
  };
  const audio: AudioEngine = { attach: unused, detach: unused, setGain: () => undefined, resume: unused, timeSeconds: unused, state: unused, sourceCount: unused, dispose: unused };
  const active: Active = new Map(o.proxies ? built.clips.map((c) => [c.id, proxyEntry(c.id)]) : []);
  const pool = Object.assign(createVideoPool<HTMLVideoElement>({ create: unused }), { sync: () => ({ active, pending: [] }) });
  const stills = o.stills(o.fetch ?? (async () => bitmap()));
  const renderer = createFrameRenderer({ canvas: { width: 1920, height: 1080 } as HTMLCanvasElement, pool, audio, gl, stills });
  renderer.setScene({ project: built.project, idx: built.idx, derived: new Map(), fps: 30, maxElements: 4 });
  return { built, renderer, draws, captures };
}
export const real = (cap: number) => (fetch: (r: StillRequest) => Promise<ImageBitmap>) => createStillFrames({ fetch, debounceMs: 0, cap });

