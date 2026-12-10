// Renderer side of the preview's still frames (phase 09a, T-011 option A2). Playback uses the 720p proxy; a PAUSED position (after a
// debounce) and a CAPTURE use one frame per video layer decoded from the original by main (media:stillFrame). This file owns the
// cache (a few 8 MB bitmaps, LRU, closed on eviction) and the scheduling; it knows nothing about GL or the timeline.
// Main runs ONE ffmpeg at a time and a new request cancels the running one, so a layer set is fetched one picture after the other.
import type { IpcChannels } from '@shared/ipc-contract';

export type StillRequest = IpcChannels['media:stillFrame']['req'];
export type FetchStill = (req: StillRequest) => Promise<ImageBitmap>;

/** Paused this long on a position before its still is asked for: a scrub (seek every ~32 ms) never triggers a decode. */
export const STILL_DEBOUNCE_MS = 250;
/** At most this many 8 MB bitmaps (1920x1080 RGBA = 8 294 400 B) are alive in the renderer: 4 x 8.3 MB. */
export const STILL_CACHE_CAP = 4;

export interface StillFrames {
  /** The cached picture for `req` (and marks it most recently used), or undefined. */
  get(req: StillRequest): ImageBitmap | undefined;
  /** Paused position: after the debounce, fetch what is missing; `onReady` once ALL are cached. Nothing missing: nothing happens. */
  want(reqs: StillRequest[], onReady: () => void): void;
  /** Capture: fetch what is missing now, one at a time. Rejects with Error('PREVIEW_STILL_FAILED') when one cannot be decoded. */
  ensure(reqs: StillRequest[]): Promise<void>;
  /** Playback started or the position changed for good: drop what is waiting; a decode already running is closed when it answers. */
  cancel(): void;
  /** Pictures that main could not decode (shown in getPreviewDebug as `stillErrors`). */
  errors(): number;
  dispose(): void;
}

/** The picture depends on the file, the source time and the size; the fingerprint keeps a relinked file from showing the old picture. */
export const stillKey = (r: StillRequest): string => `${r.asset.id}|${r.asset.fingerprint.headTailSha256}|${r.sourceUs}|${r.width}x${r.height}`;

export function createStillFrames(d: { fetch: FetchStill; debounceMs: number; cap: number }): StillFrames {
  const cache = new Map<string, ImageBitmap>(); // insertion order = least recently used first
  let gen = 0; // every want / cancel / ensure bumps it; an older step that finds a newer number gives up
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: { keys: string; ready: () => void } | null = null; // the want in its debounce or its decodes
  let ensuring = 0;
  let queue: Promise<unknown> = Promise.resolve();
  let failures = 0;
  let disposed = false;

  function store(key: string, bitmap: ImageBitmap, protect: ReadonlySet<string>): void {
    cache.get(key)?.close();
    cache.delete(key);
    cache.set(key, bitmap);
    for (const [k, old] of cache) {
      if (cache.size <= d.cap) break;
      if (protect.has(k)) continue; // a picture the current layer set still needs is never closed under it
      cache.delete(k);
      old.close();
    }
  }

  /** Throws when main could not decode it (counted unless the request was already superseded). */
  async function fetchInto(r: StillRequest, protect: ReadonlySet<string>, stale: () => boolean): Promise<boolean> {
    let bitmap: ImageBitmap;
    try {
      bitmap = await d.fetch(r);
    } catch (err) {
      if (!stale()) failures += 1;
      throw err;
    }
    if (stale()) {
      bitmap.close();
      return false;
    }
    store(stillKey(r), bitmap, protect);
    return true;
  }

  function stop(): void {
    gen += 1;
    waiting = null;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  return {
    get(r) {
      const key = stillKey(r);
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key);
        cache.set(key, hit);
      }
      return hit;
    },
    want(reqs, onReady) {
      const missing = reqs.filter((r) => !cache.has(stillKey(r)));
      const keys = reqs.map(stillKey).join('\n');
      if (waiting?.keys === keys && missing.length > 0) {
        // The same picture set is waiting for its debounce or its decode: let it finish instead of starting over. This also holds AFTER a failed
        // decode (`waiting` is kept): a redraw of the same position does not retry, so a file that cannot be decoded is not hammered on every
        // resize or refresh. The retry is the user's: pressing play (cancel) or moving the playhead clears it.
        waiting.ready = onReady;
        return;
      }
      stop();
      if (missing.length === 0 || ensuring > 0 || disposed) return;
      const mine = gen;
      const stale = (): boolean => disposed || mine !== gen;
      const protect = new Set(reqs.map(stillKey));
      const entry = { keys, ready: onReady };
      waiting = entry;
      timer = setTimeout(() => {
        timer = undefined;
        void (async () => {
          try {
            for (const r of missing) if (stale() || !(await fetchInto(r, protect, stale))) return;
          } catch {
            return; // counted by fetchInto; the proxy stays on screen
          }
          if (!stale()) entry.ready();
        })();
      }, d.debounceMs);
    },
    ensure(reqs) {
      const run = async (): Promise<void> => {
        ensuring += 1;
        stop();
        try {
          const protect = new Set(reqs.map(stillKey));
          for (const r of reqs) {
            if (cache.has(stillKey(r))) continue;
            try {
              if (!(await fetchInto(r, protect, () => disposed))) throw new Error('PREVIEW_DISPOSED');
            } catch (err) {
              throw err instanceof Error && err.message === 'PREVIEW_DISPOSED' ? err : new Error('PREVIEW_STILL_FAILED');
            }
          }
        } finally {
          ensuring -= 1;
        }
      };
      const result = queue.then(run, run);
      queue = result.catch(() => undefined);
      return result;
    },
    cancel: stop,
    errors: () => failures,
    dispose() {
      disposed = true;
      stop();
      for (const b of cache.values()) b.close();
      cache.clear();
    },
  };
}
