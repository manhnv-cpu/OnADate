// The two GL calls the compositor repeats per layer, split out of gl-compositor.ts (200-line cap): upload one picture into its texture,
// and draw one quad with the shader's uniforms.
import type { Uniforms } from './gl-program';
import type { TexRec } from './gl-textures';

/**
 * Uploads `source` when it is new or its size changed. Returns true when a picture was uploaded. A source that cannot be uploaded
 * (SecurityError from tainted media, a lost context) calls `onError` and returns false: the layer is skipped.
 */
export function uploadTexture(ctx: WebGL2RenderingContext, rec: TexRec, source: HTMLVideoElement | ImageBitmap, w: number, h: number, frameId: number, premultiply: boolean, onError: () => void): boolean {
  ctx.bindTexture(ctx.TEXTURE_2D, rec.tex);
  if (rec.frameId === frameId && rec.w === w && rec.h === h) return false;
  try {
    ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    if (rec.frameId < 0 || rec.w !== w || rec.h !== h) ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, source);
    else ctx.texSubImage2D(ctx.TEXTURE_2D, 0, 0, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, source);
  } catch {
    onError();
    return false;
  }
  rec.frameId = frameId;
  rec.w = w;
  rec.h = h;
  return true;
}

export function drawQuad(ctx: WebGL2RenderingContext, uni: Uniforms, rect: { x: number; y: number; w: number; h: number }, kind: number, opacity: number, blackMix: number, bcs: [number, number, number]): void {
  ctx.uniform4f(uni.rect, rect.x, rect.y, rect.w, rect.h);
  ctx.uniform1i(uni.kind, kind);
  ctx.uniform1f(uni.opacity, opacity);
  ctx.uniform1f(uni.blackMix, blackMix);
  ctx.uniform3f(uni.bcs, bcs[0], bcs[1], bcs[2]);
  ctx.drawArrays(ctx.TRIANGLES, 0, 3);
}
