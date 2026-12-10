// Draws a text overlay or a subtitle cue into a tight, even-sized canvas (ADR-005). ONE function for the preview texture and the
// export PNG: the only difference is `frameWidth`/`frameHeight` (canvas size vs preset size), so both get the same picture.
//  - px of the font = style.sizeRel x frameHeight; lines break at 90% of the frame width (text-layout.ts);
//  - the outline is black (TextStyle has no outline colour); `outlinePx` is px at a 1080-high frame, so it is drawn
//    outlinePx x frameHeight / 1080 wide outside the glyph edge (owner decision D2: same look on a small preview and in the export);
//  - the fonts are the bundled ones; `await ensureFontsLoaded()` first, so a first frame is never drawn with a fallback font.
// The text is user content: nothing here logs it.
import type { TextStyle } from '@shared/project/project-types';
import { hasVisibleText } from '@shared/text-overlay/overlay-spans';
import { ensureFontsLoaded, fontFor } from './font-registry';
import { layoutText, outlineWidthPx } from './text-layout';
import type { Measure } from './text-layout';

export interface RasterizeInput {
  text: string;
  style: TextStyle;
  frameWidth: number;
  frameHeight: number;
}

const context = (c: OffscreenCanvas): OffscreenCanvasRenderingContext2D => {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('RASTER_NO_2D_CONTEXT');
  return ctx;
};

/** Canvas holding the text, or null when there is nothing visible to draw. Rejects when a bundled font cannot be loaded. */
export async function rasterizeText(i: RasterizeInput): Promise<OffscreenCanvas | null> {
  if (!hasVisibleText(i.text)) return null;
  await ensureFontsLoaded();
  const { style } = i;
  const px = Math.max(1, style.sizeRel * i.frameHeight);
  const font = `${style.bold ? 700 : 400} ${px}px "${fontFor(style.fontId).family}"`;

  const probe = context(new OffscreenCanvas(1, 1));
  probe.font = font;
  const measure: Measure = (s) => {
    const m = probe.measureText(s);
    return { width: m.width, ascent: Math.max(0, m.actualBoundingBoxAscent), descent: Math.max(0, m.actualBoundingBoxDescent) };
  };
  const layout = layoutText({ text: i.text, px, frameWidth: i.frameWidth, frameHeight: i.frameHeight, outlinePx: style.outlinePx, hasBackground: style.background !== null, align: style.align }, measure);
  if (layout === null) return null;

  const canvas = new OffscreenCanvas(layout.width, layout.height);
  const ctx = context(canvas);
  if (style.background !== null) {
    ctx.fillStyle = style.background;
    ctx.fillRect(0, 0, layout.width, layout.height);
  }
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (style.outlinePx > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outlineWidthPx(style.outlinePx, i.frameHeight) * 2; // centred on the glyph edge: half of it shows outside
    ctx.strokeStyle = '#000000';
    for (const line of layout.lines) ctx.strokeText(line.text, line.x, line.baseline);
  }
  ctx.fillStyle = style.color;
  for (const line of layout.lines) ctx.fillText(line.text, line.x, line.baseline);
  return canvas;
}
