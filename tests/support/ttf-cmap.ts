// Which code points a TrueType font maps to a real glyph (cmap formats 4 and 12). Pure bytes in, a set out: no Node API, so it also
// compiles in the browser program. Used by the font tests to prove Vietnamese coverage from the files themselves.

/** Code points of every Unicode cmap subtable (format 4 and 12) that map to a glyph other than .notdef (0). */
export function cmapCodepoints(ttf: Uint8Array): Set<number> {
  const view = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength);
  const tableCount = view.getUint16(4);
  let cmap = -1;
  for (let i = 0; i < tableCount; i++) {
    const rec = 12 + 16 * i;
    if (view.getUint32(rec) === 0x636d6170) cmap = view.getUint32(rec + 8); // 'cmap'
  }
  if (cmap < 0) throw new RangeError('font has no cmap table');
  const out = new Set<number>();
  const subtables = view.getUint16(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const platform = view.getUint16(cmap + 4 + 8 * i);
    if (platform !== 0 && platform !== 3) continue; // Unicode or Windows; Macintosh Roman is not Unicode
    const at = cmap + view.getUint32(cmap + 8 + 8 * i);
    const format = view.getUint16(at);
    if (format === 4) readFormat4(view, at, out);
    else if (format === 12) readFormat12(view, at, out);
  }
  return out;
}

function readFormat4(view: DataView, at: number, out: Set<number>): void {
  const segCount = view.getUint16(at + 6) / 2;
  const ends = at + 14;
  const starts = ends + 2 * segCount + 2; // + reservedPad
  const deltas = starts + 2 * segCount;
  const rangeOffsets = deltas + 2 * segCount;
  for (let s = 0; s < segCount; s++) {
    const start = view.getUint16(starts + 2 * s);
    const end = view.getUint16(ends + 2 * s);
    const delta = view.getUint16(deltas + 2 * s);
    const rangeOffset = view.getUint16(rangeOffsets + 2 * s);
    for (let c = start; c <= end && c < 0xffff; c++) {
      const raw = rangeOffset === 0 ? 0 : view.getUint16(rangeOffsets + 2 * s + rangeOffset + 2 * (c - start)); // idRangeOffset: index into glyphIdArray
      const glyph = rangeOffset === 0 ? (c + delta) & 0xffff : raw === 0 ? 0 : (raw + delta) & 0xffff;
      if (glyph !== 0) out.add(c);
    }
  }
}

function readFormat12(view: DataView, at: number, out: Set<number>): void {
  const groups = view.getUint32(at + 12);
  for (let g = 0; g < groups; g++) {
    const rec = at + 16 + 12 * g;
    const start = view.getUint32(rec);
    const end = view.getUint32(rec + 4);
    const firstGlyph = view.getUint32(rec + 8);
    for (let c = start; c <= end; c++) if (firstGlyph + (c - start) !== 0) out.add(c);
  }
}
