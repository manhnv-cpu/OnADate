// The geometry of a text picture, with no canvas in it: where lines break and how big the picture is. The font metrics come in as a
// function, so the rules are unit tested in Node; rasterize-text.ts plugs in the real canvas measurements.
//  - lines break at 90% of the frame width (a word longer than that breaks between characters);
//  - the picture is cropped to the ink (the tallest glyph on the first line, the deepest below the last), so a tone mark stacked on
//    a capital ("Ặ") makes it taller than a plain "A";
//  - width and height are even (yuv420p halves the chroma plane) and never larger than the frame (main refuses a bigger picture).
import { hasVisibleText } from '@shared/text-overlay/overlay-spans';

export interface LineMetrics {
  /** Advance width in px. */
  width: number;
  /** Ink above / below the baseline in px, both >= 0. */
  ascent: number;
  descent: number;
}
export type Measure = (text: string) => LineMetrics;

export interface LayoutInput {
  text: string;
  /** Font size in px (sizeRel x frame height). */
  px: number;
  frameWidth: number;
  frameHeight: number;
  /** The style's `outlinePx`: pixels at a 1080-high frame (owner decision D2), scaled here by `outlineWidthPx`. */
  outlinePx: number;
  hasBackground: boolean;
  align: 'left' | 'center' | 'right';
}
export interface LaidLine {
  text: string;
  /** Left edge of the line's text inside the picture. */
  x: number;
  /** y of the baseline inside the picture. */
  baseline: number;
}
export interface TextLayout {
  width: number;
  height: number;
  lines: LaidLine[];
}

export const WRAP_RATIO = 0.9;
/** Distance between baselines, in font sizes: room for a tone mark above a capital over a descender of the previous line. */
export const LINE_PITCH = 1.25;
/** Background padding around the text, in font sizes. */
export const BACKGROUND_PAD = 0.3;
/** `TextStyle.outlinePx` is pixels at a frame this high (owner decision D2, 2026-11-28). */
export const OUTLINE_REFERENCE_HEIGHT = 1080;

/** Visible outline width in px for a frame `frameHeight` high: like the font size, it follows the frame height, so a preview canvas
 *  and the export preset show the same outline relative to the glyphs. On a 1080-high frame the ratio is exactly 1 (output unchanged). */
export function outlineWidthPx(outlinePx: number, frameHeight: number): number {
  return outlinePx * (frameHeight / OUTLINE_REFERENCE_HEIGHT);
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const even = (n: number): number => n + (n % 2);
const evenFloor = (n: number): number => Math.max(2, n - (n % 2));

/** Breaks a word that is wider than `max` between characters: every piece but the last is a full line, the last one stays open. */
function breakWord(word: string, max: number, measure: Measure): string[] {
  const pieces: string[] = [];
  let cur = '';
  for (const { segment } of graphemes.segment(word)) {
    if (cur !== '' && measure(cur + segment).width > max) {
      pieces.push(cur);
      cur = '';
    }
    cur += segment;
  }
  return [...pieces, cur];
}

function wrapParagraph(paragraph: string, max: number, measure: Measure): string[] {
  const words = paragraph.split(/ +/).filter((w) => w !== '');
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (cur !== '' && measure(`${cur} ${word}`).width <= max) {
      cur = `${cur} ${word}`;
    } else if (measure(word).width > max) {
      if (cur !== '') lines.push(cur);
      const pieces = breakWord(word, max, measure);
      cur = pieces.pop() ?? '';
      lines.push(...pieces);
    } else {
      if (cur !== '') lines.push(cur);
      cur = word;
    }
  }
  lines.push(cur);
  return lines;
}

/** Lines and picture size for `i.text`, or null when there is nothing to draw (empty, blank, zero-width characters only). */
export function layoutText(i: LayoutInput, measure: Measure): TextLayout | null {
  if (!hasVisibleText(i.text)) return null;
  const paragraphs = i.text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n');
  while (paragraphs.length > 0 && !hasVisibleText(paragraphs[0] ?? '')) paragraphs.shift();
  while (paragraphs.length > 0 && !hasVisibleText(paragraphs[paragraphs.length - 1] ?? '')) paragraphs.pop();
  const max = i.frameWidth * WRAP_RATIO;
  const texts = paragraphs.flatMap((p) => wrapParagraph(p, max, measure));
  const metrics = texts.map((t) => measure(t));

  const inset = Math.max(1, Math.ceil(outlineWidthPx(i.outlinePx, i.frameHeight)) + (i.hasBackground ? Math.round(i.px * BACKGROUND_PAD) : 0));
  const pitch = i.px * LINE_PITCH;
  const inkWidth = Math.ceil(Math.max(...metrics.map((m) => m.width)));
  const top = Math.min(...metrics.map((m, k) => k * pitch - m.ascent));
  const bottom = Math.max(...metrics.map((m, k) => k * pitch + m.descent));
  const boxWidth = even(inkWidth + 2 * inset);
  const boxHeight = even(Math.ceil(bottom - top) + 2 * inset);
  const space = boxWidth - 2 * inset;

  const lines = texts.map((text, k): LaidLine => {
    const w = metrics[k]?.width ?? 0;
    const x = i.align === 'left' ? inset : i.align === 'right' ? inset + space - w : inset + (space - w) / 2;
    return { text, x, baseline: inset + (k * pitch - top) };
  });
  return { width: Math.min(boxWidth, evenFloor(Math.floor(i.frameWidth))), height: Math.min(boxHeight, evenFloor(Math.floor(i.frameHeight))), lines };
}
