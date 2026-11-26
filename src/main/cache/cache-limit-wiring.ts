// Applies the cache limit (AppSettings.cacheLimitBytes, read live through CacheDeps.limitBytes) beyond the end of a job:
// once at startup (sweep crash leftovers, then trim) and again whenever the settings change (review M3).
// The settings listener must never throw or reject: settings-store catches a sync throw, but an async rejection would reach
// the global unhandledRejection handler (index.ts), which logs the reason with its paths. Only the errno code is logged here.
import type { CacheManager } from './cache-manager';

export interface LimitSource {
  /** Subscribes to settings changes; returns the unsubscribe function. */
  onChanged(listener: () => void): () => void;
}

export function wireCacheLimit(cache: Pick<CacheManager, 'sweepStale' | 'evictToLimit'>, source: LimitSource, log: { warn(msg: string, meta?: Record<string, unknown>): void }): () => void {
  const failed = (err: unknown): void => log.warn('cache eviction failed', { code: (err as NodeJS.ErrnoException | undefined)?.code ?? 'unknown' });
  const evict = async (): Promise<void> => {
    try {
      await cache.evictToLimit();
    } catch (err) {
      failed(err);
    }
  };
  void (async () => {
    try {
      await cache.sweepStale();
      await cache.evictToLimit();
    } catch (err) {
      failed(err);
    }
  })();
  return source.onChanged(() => void evict());
}
