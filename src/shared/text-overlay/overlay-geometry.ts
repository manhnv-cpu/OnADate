// Where a text picture sits on the frame. ONE function for export (overlay x:y) and preview (10b), so both put the same pixel
// in the same place. Coordinates are normalised 0..1 of the project frame (ADR-005); the result is an even pixel count because
// yuv420p chroma is half resolution (an odd offset would smear the text edge by half a chroma sample).
import type { TextOverlay } from '../project/project-types';

/** Subtitle cues have no position of their own in the MVP: bottom centre (ADR-005, owner decision 2026-11-27). */
export const SUBTITLE_POSITION: TextOverlay['position'] = { x: 0.5, y: 0.9, anchor: 'center' };

interface Size {
  width: number;
  height: number;
}

/** Nearest even integer; `+ 0` keeps -0 out (it would print as "-0" in a filter graph). */
const even = (v: number): number => Math.round(v / 2) * 2 + 0;

/**
 * Top-left corner of a `size` picture. `center` puts the picture's centre on the point, `topLeft` its corner.
 * May be negative (text wider than the frame): `overlay` crops what falls outside.
 */
export function overlayOriginPx(pos: TextOverlay['position'], size: Size, frame: Size): { x: number; y: number } {
  const px = pos.x * frame.width;
  const py = pos.y * frame.height;
  return pos.anchor === 'center' ? { x: even(px - size.width / 2), y: even(py - size.height / 2) } : { x: even(px), y: even(py) };
}
