// The export dialog's readable message for a refused text picture (owner addition A). Main refuses with VALIDATION_ERROR and a
// closed list of `details.reason` values (`raster-*`, src/main/export/export-raster-check.ts). The request and its pictures are built
// from ONE project snapshot (export-flow.ts begin), so `unknown-ref`/`duplicate`/`missing` mean the renderer and main disagree on the
// list (a bug, not a race); `not-png`/`size-mismatch` mean an unusable picture; `too-large` is the one a user can reach.
const KEYS = new Map<string, string>([
  ['raster-unknown-ref', 'text.raster.refused.mismatch'],
  ['raster-duplicate', 'text.raster.refused.mismatch'],
  ['raster-missing', 'text.raster.refused.mismatch'],
  ['raster-not-png', 'text.raster.refused.invalid'],
  ['raster-size-mismatch', 'text.raster.refused.invalid'],
  ['raster-too-large', 'text.raster.refused.tooLarge'],
]);

/** Locale key for a `raster-*` refusal reason, or null when the reason is not a text-picture one (the dialog then uses its own message). */
export function rasterRefusalKey(reason: string | null): string | null {
  return reason === null ? null : (KEYS.get(reason) ?? null);
}
