// Where a video sits inside the output frame. The same rule is used by the export (scale + pad), so preview and export agree
// pixel for pixel (P00 spike, wave 2A section 9): s = min(bw/vw, bh/vh); w, h = round(v * s); x, y = floor((b - size) / 2).
export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** null while the video has no size yet (metadata not loaded). */
export function fitContain(videoW: number, videoH: number, boxW: number, boxH: number): PixelRect | null {
  if (!(videoW > 0) || !(videoH > 0) || !(boxW > 0) || !(boxH > 0)) return null;
  const s = Math.min(boxW / videoW, boxH / videoH);
  const w = Math.round(videoW * s);
  const h = Math.round(videoH * s);
  return { x: Math.floor((boxW - w) / 2), y: Math.floor((boxH - h) / 2), w, h };
}
