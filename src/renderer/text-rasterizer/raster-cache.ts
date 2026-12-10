// Least-recently-used cache of the preview's text bitmaps (NFR-004: draw again only when the text, the style or the frame size
// changes). A bitmap that falls out is close()d here, which is why a capture does NOT use this cache (D2, ADR-005): it would close
// a bitmap another frame is still waiting to draw. Entries are promises, so two frames asking for the same text share one drawing.
export const RASTER_CACHE_CAP = 32;

export interface Closable {
  close(): void;
}

export interface RasterCache<V extends Closable> {
  /** The cached value for `key` (drawn by `make` when missing). A rejection is not cached: the next call tries again. */
  get(key: string, make: () => Promise<V>): Promise<V>;
  size(): number;
  /** Closes and forgets everything. */
  clear(): void;
}

export function createRasterCache<V extends Closable>(cap: number): RasterCache<V> {
  const entries = new Map<string, Promise<V>>(); // insertion order = recency order (oldest first)
  const closeLater = (p: Promise<V>): void => void p.then((v) => v.close(), () => undefined);
  return {
    get(key, make) {
      const hit = entries.get(key);
      if (hit) {
        entries.delete(key);
        entries.set(key, hit); // now the most recent
        return hit;
      }
      const made = make();
      entries.set(key, made);
      made.catch(() => {
        if (entries.get(key) === made) entries.delete(key);
      });
      while (entries.size > cap) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        const gone = entries.get(oldest);
        entries.delete(oldest);
        if (gone) closeLater(gone);
      }
      return made;
    },
    size: () => entries.size,
    clear() {
      for (const p of entries.values()) closeLater(p);
      entries.clear();
    },
  };
}

/** The preview's cache (one per page: the compositor uploads from these bitmaps and keeps its own texture LRU on top). */
export const rasterCache: RasterCache<ImageBitmap> = createRasterCache<ImageBitmap>(RASTER_CACHE_CAP);
