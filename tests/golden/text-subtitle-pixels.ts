// Picture checks for the text / subtitle golden cases: size, ink (the black outline of burnt-in text), where it is and how big it is, and the
// box of the default subtitle style. Plain Node + the vendored ffmpeg. Fixture A is a soft gradient under a frame-code strip at the top, so
// below the strip only the outline (or box) of burnt-in text is dark (luma < 32), and only text glyphs are bright inside a box. SSIM alone
// cannot tell a text missing on both sides, a text of half the size, or a text shifted on both sides from a correct one.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FFMPEG = resolve(__dirname, '../../vendor/ffmpeg/bin/ffmpeg');

/** Rows (and optionally columns) as fractions of the picture. */
export interface Band {
  fromY: number;
  toY: number;
  fromX?: number;
  toX?: number;
}
/** Width and height from the IHDR chunk of a PNG (what the file really is, not what the preset table says). */
export function pngSize(png: string): { width: number; height: number } {
  const head = readFileSync(png).subarray(0, 24);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}
/** Luma of a band; `width` is the width of the cropped band, `x0`/`y0` its offset in pixels. */
function bandGray(png: string, band: Band): { gray: Buffer; width: number; height: number; x0: number; y0: number } {
  const size = pngSize(png);
  const x0 = Math.round((band.fromX ?? 0) * size.width);
  const width = Math.round((band.toX ?? 1) * size.width) - x0;
  const y0 = Math.round(band.fromY * size.height);
  const rows = Math.round(band.toY * size.height) - y0;
  const args = ['-v', 'error', '-i', png, '-vf', `crop=${width}:${rows}:${x0}:${y0},format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'];
  return { gray: execFileSync(FFMPEG, args, { maxBuffer: 1 << 26 }), width, height: size.height, x0, y0 };
}
/** Mean luma (0-255) of a band. */
export function lumaMean(png: string, band: Band): number {
  const { gray } = bandGray(png, band);
  return gray.reduce((sum, v) => sum + v, 0) / gray.length;
}

export interface Ink {
  dark: number;
  total: number;
  /** Bounding box and mean row of the dark pixels as fractions of the picture (NaN when there are none); `centreX` is the box's middle. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centreX: number;
  centreY: number;
}
/** Dark pixels (luma < 32) of a band. */
export function inkOf(png: string, band: Band): Ink {
  const { gray, width, height, x0, y0 } = bandGray(png, band);
  const full = pngSize(png).width;
  let dark = 0;
  let sumRow = 0;
  const lo = { x: Infinity, y: Infinity };
  const hi = { x: -1, y: -1 };
  gray.forEach((luma, i) => {
    if (luma >= 32) return;
    const row = Math.floor(i / width);
    const col = i % width;
    dark += 1;
    sumRow += row;
    lo.x = Math.min(lo.x, col);
    hi.x = Math.max(hi.x, col);
    lo.y = Math.min(lo.y, row);
    hi.y = Math.max(hi.y, row);
  });
  const ok = dark > 0;
  const fx = (col: number): number => (ok ? (x0 + col) / full : NaN);
  const fy = (row: number): number => (ok ? (y0 + row) / height : NaN);
  return { dark, total: gray.length, minX: fx(lo.x), maxX: fx(hi.x), minY: fy(lo.y), maxY: fy(hi.y), centreX: fx((lo.x + hi.x) / 2), centreY: fy(sumRow / Math.max(1, dark)) };
}

/**
 * Where ink must be. `scan` = rows looked at; `within` = rows all ink must lie in; `centreY` = mean row, `centreX` = middle of the ink box: literals,
 * NOT read from src (a shared shift of the position must be seen). `minWidth`/`minHeight` = the least ink box (fractions of the picture): about 0.8 x
 * the measured box, so text at half size fails.
 */
export interface InkSpec {
  scan: Band;
  within: Band;
  centreY: number;
  centreX: number;
  minWidth: number;
  minHeight: number;
}
/**
 * Measured, 1080p text (centre 0.5, 0.5): ink x 0.232-0.767 (width 0.535), y 0.448-0.549 (height 0.101), mean row 0.501.
 * Measured, vertical text (2 lines, 154 px font): ink x 0.0565-0.9389 (width 0.882), y 0.3984-0.6000 (height 0.202). The scan stays inside the video
 * of the 9:16 frame (rows 0.373-0.658; black bars above and below are dark too).
 */
export const TEXT_INK: InkSpec = { scan: { fromY: 0.4, toY: 0.6 }, within: { fromY: 0.43, toY: 0.57 }, centreY: 0.5, centreX: 0.5, minWidth: 0.43, minHeight: 0.08 };
export const TEXT_INK_VERTICAL: InkSpec = { scan: { fromY: 0.38, toY: 0.65 }, within: { fromY: 0.39, toY: 0.61 }, centreY: 0.5, centreX: 0.5, minWidth: 0.7, minHeight: 0.16 };
/** Subtitle: SUBTITLE_POSITION y = 0.9 (ADR-005, owner 2026-11-27), pinned as a literal. Measured ink y 0.855-0.944 (height 0.085-0.090), x width 0.371-0.437, mean row 0.900-0.902. */
export const SUBTITLE_Y = 0.9;
export const SUBTITLE_INK: InkSpec = { scan: { fromY: 0.2, toY: 1 }, within: { fromY: SUBTITLE_Y - 0.06, toY: SUBTITLE_Y + 0.06 }, centreY: SUBTITLE_Y, centreX: 0.5, minWidth: 0.29, minHeight: 0.068 };
/** Measured 7 800-9 900 dark px (1080p) and 36 900 (vertical) where text shows, 0 where it does not. An all-dark picture (half the band or more) is a failure, not text. */
export const INK_PRESENT_MIN = 2000;
export const INK_ABSENT_MAX = 20;
export const INK_CENTRE_TOL = 0.005;
/** Which cue is on screen is told by the width of its ink box. Measured per cue 0.4094-0.4099 / 0.3708 / 0.4370 over 16 pictures (both sides, 4 runs): spread <= 0.0005; the closest pair of cues is 0.0273 apart. 0.008 (15 px) is 16x the spread and under a third of that gap. */
export const CUE_WIDTH_TOL = 0.008;
const CENTRE_X_TOL = 0.01; // measured 0.4977-0.5008
const MARGIN_X = 0.02; // ink never touches the left or right edge (measured margins 0.0565 and 0.061 in the 1080-wide frame)

/** Why a picture does not match "text shown" / "no text" (null when it does). */
export function inkProblem(ink: Ink, spec: InkSpec, shouldShow: boolean, wantWidth?: number): string | null {
  if (!shouldShow) return ink.dark <= INK_ABSENT_MAX ? null : `${ink.dark} dark px, none expected`;
  if (ink.dark < INK_PRESENT_MIN || ink.dark >= ink.total / 2) return `${ink.dark} of ${ink.total} px dark, text expected`;
  const rows = `rows ${ink.minY.toFixed(3)}-${ink.maxY.toFixed(3)} mean ${ink.centreY.toFixed(4)}`;
  if (Math.abs(ink.centreY - spec.centreY) > INK_CENTRE_TOL || ink.minY < spec.within.fromY || ink.maxY > spec.within.toY) return `ink ${rows}, want inside ${spec.within.fromY}-${spec.within.toY} around ${spec.centreY}`;
  const cols = `cols ${ink.minX.toFixed(3)}-${ink.maxX.toFixed(3)}`;
  if (Math.abs(ink.centreX - spec.centreX) > CENTRE_X_TOL || ink.minX < MARGIN_X || ink.maxX > 1 - MARGIN_X) return `ink ${cols}, want centred on ${spec.centreX} and inside ${MARGIN_X}-${1 - MARGIN_X}`;
  const [w, h] = [ink.maxX - ink.minX, ink.maxY - ink.minY];
  if (w < spec.minWidth || h < spec.minHeight) return `ink box ${w.toFixed(3)} x ${h.toFixed(3)}, want at least ${spec.minWidth} x ${spec.minHeight} (${cols}, ${rows})`;
  if (wantWidth !== undefined && Math.abs(w - wantWidth) > CUE_WIDTH_TOL) return `ink box width ${w.toFixed(4)}, want ${wantWidth} +/- ${CUE_WIDTH_TOL}: the wrong cue is on screen`;
  return null;
}

/**
 * Default subtitle style (Regular, no outline, box #00000099): no black outline, so the box is found by what it does to the picture: pixels that
 * are darker by more than 20 luma than the same pixel of the no-cue picture. Measured: box mask 90 400-90 500 px, mean row 0.8993, band drop 36.8-38.2
 * luma, band above 0.00-0.02, glyph pixels (luma > 180) in the box rectangle 14 650-14 700 on both sides (0 in the no-cue picture inside the box).
 */
export const BOX_BAND: Band = { fromY: 0.86, toY: 0.94 };
export const ABOVE_BAND: Band = { fromY: 0.7, toY: 0.82 };
const GLYPH_BAND: Band = { fromY: 0.86, toY: 0.94, fromX: 0.22, toX: 0.78 }; // inside the box (measured box x 0.2125-0.787, rows 0.856-0.9435)
const BOX_SEARCH: Band = { fromY: 0.8, toY: 1 };
export const BOX_LUMA_DROP_MIN = 20;
export const ABOVE_LUMA_DRIFT_MAX = 1;
export const BOX_MASK_MIN = 68_000; // 0.75 x measured; a box of half the size has a quarter of the pixels
export const GLYPH_BRIGHT_MIN = 11_000; // 0.75 x measured; a box with no glyphs, or glyphs at half size, falls far below
const BOX_CENTRE_TOL = 0.005; // measured 0.8993 vs SUBTITLE_Y

export function boxProblem(withCue: string, noCue: string): { text: string; problem: string | null } {
  const drop = lumaMean(noCue, BOX_BAND) - lumaMean(withCue, BOX_BAND);
  const drift = Math.abs(lumaMean(noCue, ABOVE_BAND) - lumaMean(withCue, ABOVE_BAND));
  const [a, b] = [bandGray(withCue, BOX_SEARCH), bandGray(noCue, BOX_SEARCH)];
  let maskPx = 0;
  let sumRow = 0;
  a.gray.forEach((luma, i) => {
    if ((b.gray[i] ?? 0) - luma <= 20) return;
    maskPx += 1;
    sumRow += Math.floor(i / a.width);
  });
  const meanRow = maskPx > 0 ? (a.y0 + sumRow / maskPx) / a.height : NaN;
  const g = bandGray(withCue, GLYPH_BAND);
  const bright = g.gray.reduce((n, luma) => (luma > 180 ? n + 1 : n), 0);
  const text = `box-band drop ${drop.toFixed(2)}, above-band drift ${drift.toFixed(2)}, box mask ${maskPx} px, box mean row ${meanRow.toFixed(4)}, glyph px ${bright}`;
  const bad = drop < BOX_LUMA_DROP_MIN || drift > ABOVE_LUMA_DRIFT_MAX || maskPx < BOX_MASK_MIN || !(Math.abs(meanRow - SUBTITLE_Y) <= BOX_CENTRE_TOL) || bright < GLYPH_BRIGHT_MIN;
  return { text, problem: bad ? text : null };
}
