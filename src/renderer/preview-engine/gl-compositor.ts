// WebGL2 compositor: video textures (one per `<video>`, re-uploaded only when the decoder presented a new frame), the
// shader of gl-shaders.ts, text/subtitle bitmaps on top, and an offscreen framebuffer for captures at any size.
import type { FreshFrame } from './frame-stats';
import { fitContain } from './layout';
import { buildProgram, pngDataUrl, readOffscreen } from './gl-program';
import type { Uniforms } from './gl-program';
import { createTextureStore } from './gl-textures';
import type { TexRec } from './gl-textures';
import type { OverlayBitmap } from './passes/overlay-pass';

export interface GlLayer {
  /** The clip this layer shows: the frame statistics judge each clip on its own. */
  clipId: string;
  el: HTMLVideoElement;
  /** Frames the decoder presented for this element; the texture is re-uploaded when it changes. */
  frameId: number;
  /** Timeline time of that frame's content (for the frame statistics). */
  contentUs: number;
  opacity: number;
  blackMix: number;
  bcs: [number, number, number];
}
export interface GlHooks {
  onLost(): void;
  onRestored(): void;
  /** The context came back but could not be rebuilt; the compositor stays lost. */
  onRestoreFailed(): void;
}
export interface RenderResult {
  uploaded: number;
  fresh: FreshFrame[];
}
export interface GlCompositor {
  /** Draws onto the canvas; returns how many textures got a new picture and the clip and content time of each such layer. */
  render(layers: GlLayer[], overlays: OverlayBitmap[]): RenderResult;
  /** Draws at width x height into an offscreen framebuffer and returns a PNG data URL. Throws RangeError / Error('PREVIEW_GL_UNAVAILABLE'). */
  renderToDataUrl(layers: GlLayer[], overlays: OverlayBitmap[], width: number, height: number): string;
  /** The pool recycled `el`: free its texture so the next clip never sees the old picture. */
  releaseTexture(el: HTMLVideoElement): void;
  isLost(): boolean;
  errorCount(): number;
  dispose(): void;
}

/** The part of HTMLCanvasElement the compositor needs (a fake in unit tests). */
export interface GlCanvas {
  width: number;
  height: number;
  getContext(type: 'webgl2', attributes?: WebGLContextAttributes): WebGL2RenderingContext | null;
  addEventListener(type: 'webglcontextlost' | 'webglcontextrestored', listener: (e: Event) => void): void;
  removeEventListener(type: 'webglcontextlost' | 'webglcontextrestored', listener: (e: Event) => void): void;
}

export function createGlCompositor(canvas: GlCanvas, hooks: GlHooks): GlCompositor {
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let u: Uniforms | null = null;
  const store = createTextureStore();
  let lost = false;
  let errors = 0;
  let renders = 0;

  function init(): void {
    const ctx = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!ctx) throw new Error('PREVIEW_GL_UNAVAILABLE');
    const built = buildProgram(ctx);
    u = built.uniforms;
    ctx.useProgram(built.program);
    ctx.uniform1i(u.tex, 0);
    gl = ctx;
    program = built.program;
    store.reset();
  }
  init();

  const onLost = (e: Event): void => {
    e.preventDefault(); // allows webglcontextrestored
    lost = true;
    gl = null; // every GL object died with the context
    program = null;
    store.reset();
    hooks.onLost();
  };
  const onRestored = (): void => {
    try {
      init();
    } catch {
      errors += 1; // must not throw into the browser's event dispatch; the engine hears about it through the hook
      hooks.onRestoreFailed();
      return;
    }
    lost = false;
    hooks.onRestored();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  /** Uploads `source` when it is new or its size changed. Returns true when a picture was uploaded; a tainted source counts as an error. */
  function upload(ctx: WebGL2RenderingContext, rec: TexRec, source: HTMLVideoElement | ImageBitmap, w: number, h: number, frameId: number, premultiply: boolean): boolean {
    ctx.bindTexture(ctx.TEXTURE_2D, rec.tex);
    if (rec.frameId === frameId && rec.w === w && rec.h === h) return false;
    try {
      ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
      if (rec.frameId < 0 || rec.w !== w || rec.h !== h) ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, source);
      else ctx.texSubImage2D(ctx.TEXTURE_2D, 0, 0, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, source);
    } catch {
      errors += 1; // SecurityError (tainted media) or a lost context: the layer is skipped, the count is visible in the debug hook
      return false;
    }
    rec.frameId = frameId;
    rec.w = w;
    rec.h = h;
    return true;
  }

  function drawQuad(ctx: WebGL2RenderingContext, uni: Uniforms, rect: { x: number; y: number; w: number; h: number }, kind: number, opacity: number, blackMix: number, bcs: [number, number, number]): void {
    ctx.uniform4f(uni.rect, rect.x, rect.y, rect.w, rect.h);
    ctx.uniform1i(uni.kind, kind);
    ctx.uniform1f(uni.opacity, opacity);
    ctx.uniform1f(uni.blackMix, blackMix);
    ctx.uniform3f(uni.bcs, bcs[0], bcs[1], bcs[2]);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
  }

  function draw(layers: GlLayer[], overlays: OverlayBitmap[], w: number, h: number): RenderResult {
    if (!gl || !u || lost) throw new Error('PREVIEW_GL_UNAVAILABLE');
    const ctx = gl;
    ctx.viewport(0, 0, w, h);
    ctx.clearColor(0, 0, 0, 1);
    ctx.clear(ctx.COLOR_BUFFER_BIT);
    ctx.enable(ctx.BLEND);
    ctx.blendFunc(ctx.ONE, ctx.ONE_MINUS_SRC_ALPHA);
    ctx.uniform2f(u.size, w, h);
    ctx.activeTexture(ctx.TEXTURE0);
    const result: RenderResult = { uploaded: 0, fresh: [] };
    for (const layer of layers) {
      const vw = layer.el.videoWidth;
      const vh = layer.el.videoHeight;
      const rect = fitContain(vw, vh, w, h);
      const rec = rect ? store.video(ctx, layer.el, vw, vh) : null;
      if (!rect || !rec) continue;
      if (upload(ctx, rec, layer.el, vw, vh, layer.frameId, false)) {
        result.uploaded += 1;
        result.fresh.push({ clipId: layer.clipId, contentUs: layer.contentUs });
      }
      if (rec.frameId < 0) continue; // nothing uploaded yet: skip the layer instead of drawing an empty texture
      drawQuad(ctx, u, rect, 0, layer.opacity, layer.blackMix, layer.bcs);
    }
    for (const o of overlays) {
      if (o.bitmap.width === 0 || o.bitmap.height === 0) continue; // its producer already closed it
      const rec = store.overlay(ctx, o.bitmap, o.bitmap.width, o.bitmap.height);
      if (!rec) continue;
      upload(ctx, rec, o.bitmap, o.bitmap.width, o.bitmap.height, 0, true);
      drawQuad(ctx, u, { x: o.x, y: o.y, w: o.width, h: o.height }, 1, 1, 0, [0, 1, 1]);
    }
    ctx.disable(ctx.BLEND);
    return result;
  }

  return {
    render(layers, overlays) {
      const result = draw(layers, overlays, canvas.width, canvas.height);
      renders += 1;
      if (gl && renders % 60 === 1 && gl.getError() !== gl.NO_ERROR) errors += 1;
      return result;
    },
    renderToDataUrl(layers, overlays, width, height) {
      if (!gl || lost) throw new Error('PREVIEW_GL_UNAVAILABLE');
      const ctx = gl;
      const pixels = readOffscreen(ctx, width, height, () => draw(layers, overlays, width, height));
      if (ctx.getError() !== ctx.NO_ERROR) errors += 1;
      ctx.viewport(0, 0, canvas.width, canvas.height);
      return pngDataUrl(pixels, width, height);
    },
    releaseTexture: (el) => store.release(gl, el),
    isLost: () => lost,
    errorCount: () => errors,
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (gl) {
        store.disposeAll(gl);
        if (program) gl.deleteProgram(program);
        // No loseContext() here: the canvas may be reused (React StrictMode mounts, cleans up and mounts again on the same
        // canvas) and would get this same, now lost, context back. The context goes away with its canvas.
      }
      gl = null;
      program = null;
    },
  };
}
