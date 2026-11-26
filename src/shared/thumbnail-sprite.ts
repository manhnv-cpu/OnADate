// Layout of the thumbnail sprite, shared by the main process (ffmpeg `tile` job) and the renderer (cropping cells out of it).
// One PNG, fixed 160x90 cells, one cell per THUMB_INTERVAL_US, filled row by row; `columns` shrinks for short clips so the
// image is not mostly empty. Bounded on purpose: 3600 cells = 50 x 72 cells = 8000 x 6480 px, inside a 16384 px GPU texture.
export const THUMB_CELL_WIDTH = 160;
export const THUMB_CELL_HEIGHT = 90;
export const THUMB_INTERVAL_US = 1_000_000;
export const THUMB_MAX_COUNT = 3600; // 60 minutes at 1 per second (BR-005)
export const THUMB_MAX_COLUMNS = 50;

export interface ThumbnailGrid {
  count: number;
  columns: number;
  rows: number;
}

/** Cells, columns and rows of the sprite of a clip of `durationUs`. Cell i (0-based) is at column i % columns, row floor(i / columns). */
export function thumbnailGrid(durationUs: number): ThumbnailGrid {
  const seconds = Number.isFinite(durationUs) && durationUs > 0 ? Math.ceil(durationUs / THUMB_INTERVAL_US) : 1;
  const count = Math.min(THUMB_MAX_COUNT, Math.max(1, seconds));
  const columns = Math.min(THUMB_MAX_COLUMNS, count);
  return { count, columns, rows: Math.ceil(count / columns) };
}
