// Audit S-03: what main accepts as a text picture in `export:start` (ADR-005). The renderer draws each text overlay / subtitle cue to a
// PNG and sends the bytes with the request; ffmpeg then decodes them. Before any byte is written to disk:
//  - the ids are exactly the items that show in the export (requiredRasterIds): no unknown, no repeat, none missing;
//  - each picture is a PNG whose IHDR says the size the request declares, and fits the preset frame;
//  - <= 8 MiB per picture and <= 256 MiB in all (the request is already in memory; this stops it growing on disk).
// Reasons are a closed list; no id, size or byte is echoed back. Pure.
import { fail, ok } from '@shared/app-error';
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ExportRequest, Result } from '@shared/ipc-contract';
import { requiredRasterIds } from '@shared/text-overlay/overlay-spans';

export const MAX_RASTER_BYTES = 8 * 1024 * 1024;
export const MAX_RASTER_TOTAL_BYTES = 256 * 1024 * 1024;

type RasterReason = 'raster-unknown-ref' | 'raster-duplicate' | 'raster-missing' | 'raster-not-png' | 'raster-size-mismatch' | 'raster-too-large';
const refuse = (reason: RasterReason): Result<Record<string, never>> => fail('VALIDATION_ERROR', 'A text picture of the export request is not valid', { reason });

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const IHDR = [0x49, 0x48, 0x44, 0x52];

/** Width and height from the IHDR chunk that must follow the signature (length 13, type IHDR), or null when the bytes are not that. */
function pngSize(png: Uint8Array): { width: number; height: number } | null {
  if (png.length < 33 || SIGNATURE.some((b, i) => png[i] !== b) || IHDR.some((b, i) => png[12 + i] !== b)) return null;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (view.getUint32(8) !== 13) return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

export function checkRasters(r: ExportRequest): Result<Record<string, never>> {
  const required = new Set(requiredRasterIds(r.project, r.burnSubtitles));
  const seen = new Set<string>();
  for (const x of r.rasters) {
    if (!required.has(x.refId)) return refuse('raster-unknown-ref');
    if (seen.has(x.refId)) return refuse('raster-duplicate');
    seen.add(x.refId);
  }
  if (seen.size < required.size) return refuse('raster-missing');

  let total = 0;
  for (const x of r.rasters) {
    if (x.png.length > MAX_RASTER_BYTES) return refuse('raster-too-large');
    total += x.png.length;
  }
  if (total > MAX_RASTER_TOTAL_BYTES) return refuse('raster-too-large');

  const frame = EXPORT_PRESETS[r.presetId];
  for (const x of r.rasters) {
    const size = pngSize(x.png);
    if (size === null) return refuse('raster-not-png');
    if (size.width !== x.width || size.height !== x.height) return refuse('raster-size-mismatch');
    if (size.width > frame.width || size.height > frame.height) return refuse('raster-too-large');
  }
  return ok({});
}
