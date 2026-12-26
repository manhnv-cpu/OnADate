// Electron-free checks around the hidden raster page of `beto-cli render` (cli-raster-host.ts uses them; unit-tested without Electron).
// The page is our own code, but it is still a renderer: its reply is shape-checked before it becomes ExportRequest.rasters, and only the
// hidden window, on the raster page, may ask for the job. export-service's checkRasters still checks refs, PNG header and byte caps afterwards.
import type { ExportRequest } from '@shared/ipc-contract';
import { isAppUrl } from '../security/app-origin';
import { CLI_RASTER_PAGE_PATH } from '../../renderer/cli-raster/cli-raster-contract';
import type { CliRasterResult } from '../../renderer/cli-raster/cli-raster-contract';

const STATUS_WORD = /^RASTER_[A-Z_]+$/;
const FAILED: CliRasterResult = { ok: false, reason: 'RASTER_FAILED' };
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSize = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

function parseItem(v: unknown): ExportRequest['rasters'][number] | null {
  if (!isRecord(v)) return null;
  const { refId, png, width, height } = v;
  return typeof refId === 'string' && png instanceof Uint8Array && isSize(width) && isSize(height) ? { refId, png, width, height } : null;
}

/** `maxItems`: how many pictures the project needs (a longer list is refused before anything is copied). */
export function parseCliRasterResult(value: unknown, maxItems = Number.POSITIVE_INFINITY): CliRasterResult {
  if (!isRecord(value)) return FAILED;
  if (value.ok === false) return typeof value.reason === 'string' && STATUS_WORD.test(value.reason) ? { ok: false, reason: value.reason } : FAILED;
  if (value.ok !== true || !Array.isArray(value.rasters) || value.rasters.length > maxItems) return FAILED;
  const rasters: ExportRequest['rasters'] = [];
  for (const raw of value.rasters as unknown[]) {
    const item = parseItem(raw);
    if (item === null) return FAILED;
    rasters.push(item);
  }
  return { ok: true, rasters };
}

export interface RasterSender {
  senderId: number;
  windowId: number;
  frameUrl: string | undefined;
}

/** The hidden window's own web contents, and its main frame must be the raster page of app://beto (exact host via isAppUrl, exact path). */
export function isCliRasterSender(s: RasterSender): boolean {
  if (s.senderId !== s.windowId || s.frameUrl === undefined) return false;
  try {
    const url = new URL(s.frameUrl);
    return isAppUrl(url) && url.pathname === CLI_RASTER_PAGE_PATH;
  } catch {
    return false;
  }
}
