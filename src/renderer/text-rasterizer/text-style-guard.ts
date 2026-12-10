// What the project file accepts in a text style (project-schema-defs.ts: 0 < sizeRel <= 1, outlinePx >= 0, #RRGGBBAA colours) and in a
// text position (x, y in 0..1). The edit commands check it so the inspector can never put the project in a state `project:save` refuses.
import type { TextOverlay, TextStyle } from '@shared/project/project-types';

const RGBA = /^#[0-9A-Fa-f]{8}$/;

/** Throws RangeError (message names the field only, never the value) when `s` is not a style the schema accepts. */
export function assertTextStyle(s: TextStyle): void {
  if (typeof s.fontId !== 'string' || s.fontId === '') throw new RangeError('text style: fontId');
  if (!Number.isFinite(s.sizeRel) || s.sizeRel <= 0 || s.sizeRel > 1) throw new RangeError('text style: sizeRel');
  if (!Number.isFinite(s.outlinePx) || s.outlinePx < 0) throw new RangeError('text style: outlinePx');
  if (typeof s.color !== 'string' || !RGBA.test(s.color)) throw new RangeError('text style: color');
  if (s.background !== null && (typeof s.background !== 'string' || !RGBA.test(s.background))) throw new RangeError('text style: background');
  if (s.align !== 'left' && s.align !== 'center' && s.align !== 'right') throw new RangeError('text style: align');
  if (typeof s.bold !== 'boolean') throw new RangeError('text style: bold');
}

export function assertTextPosition(p: TextOverlay['position']): void {
  const inUnit = (n: number): boolean => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!inUnit(p.x) || !inUnit(p.y)) throw new RangeError('text position: x, y');
  if (p.anchor !== 'center' && p.anchor !== 'topLeft') throw new RangeError('text position: anchor');
}
