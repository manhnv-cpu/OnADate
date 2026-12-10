// GPU texture bookkeeping for the compositor. Ownership rules (H1/M5 of the code review):
//  - a video texture belongs to one `<video>` element for as long as the pool lets a clip use it; `release` frees it the
//    moment the element is recycled, so the next clip can never be drawn with the previous clip's picture;
//  - an overlay texture belongs to the compositor, keyed by the producer's ImageBitmap, and lives in a small LRU
//    (OVERLAY_TEXTURE_CAP); the bitmap itself stays the producer's: phase 10 closes an overlay (see overlay-pass.ts), and a still frame
//    (phase 09a) is closed by still-frames.ts when it is evicted (the Map may keep a closed bitmap until the LRU drops it: it holds no pixels);
//  - when the context is lost or the compositor is disposed everything is dropped or deleted in one place.

/** Per-texture state: `frameId` is what was uploaded last (-1 = nothing yet). */
export interface TexRec {
  tex: WebGLTexture;
  frameId: number;
  w: number;
  h: number;
}

export const OVERLAY_TEXTURE_CAP = 8;

export interface TextureStore {
  video(ctx: WebGL2RenderingContext, el: object, w: number, h: number): TexRec | null;
  overlay(ctx: WebGL2RenderingContext, bitmap: object, w: number, h: number): TexRec | null;
  /** Deletes the texture of `el` (if any) so a recycled element starts from a blank record. */
  release(ctx: WebGL2RenderingContext | null, el: object): void;
  /** The GL context was replaced: the old objects died with it, forget them without calling delete. */
  reset(): void;
  disposeAll(ctx: WebGL2RenderingContext | null): void;
  liveCount(): number;
}

function create(ctx: WebGL2RenderingContext, w: number, h: number): TexRec | null {
  const tex = ctx.createTexture();
  if (!tex) return null;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  return { tex, frameId: -1, w, h };
}

export function createTextureStore(): TextureStore {
  let videos = new WeakMap<object, TexRec>();
  let overlays = new Map<object, TexRec>();
  const live = new Set<TexRec>();

  const drop = (ctx: WebGL2RenderingContext | null, rec: TexRec): void => {
    live.delete(rec);
    ctx?.deleteTexture(rec.tex);
  };

  return {
    video(ctx, el, w, h) {
      const existing = videos.get(el);
      if (existing) return existing;
      const rec = create(ctx, w, h);
      if (!rec) return null;
      videos.set(el, rec);
      live.add(rec);
      return rec;
    },
    overlay(ctx, bitmap, w, h) {
      const existing = overlays.get(bitmap);
      if (existing) {
        overlays.delete(bitmap); // move to the most-recent end
        overlays.set(bitmap, existing);
        return existing;
      }
      const rec = create(ctx, w, h);
      if (!rec) return null;
      overlays.set(bitmap, rec);
      live.add(rec);
      for (const [key, old] of overlays) {
        if (overlays.size <= OVERLAY_TEXTURE_CAP) break;
        overlays.delete(key);
        drop(ctx, old);
      }
      return rec;
    },
    release(ctx, el) {
      const rec = videos.get(el);
      if (!rec) return;
      videos.delete(el);
      drop(ctx, rec);
    },
    reset() {
      videos = new WeakMap();
      overlays = new Map();
      live.clear();
    },
    disposeAll(ctx) {
      for (const rec of [...live]) drop(ctx, rec);
      videos = new WeakMap();
      overlays = new Map();
    },
    liveCount: () => live.size,
  };
}
