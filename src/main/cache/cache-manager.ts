// Disk cache of derived media (proxy, thumbnail sprite, waveform) with LRU eviction (OQ-017, database/INDEX_STRATEGY.md).
// Layout: <proxies|thumbs|waveforms>/<fingerprintKey>/<file>. The LRU unit is the key. cache-index.json = { key, bytes,
// lastUsedAt }[]; lookups only touch it in memory, anything that changes the disk persists it. Electron-free: the app wires
// real paths in at startup (configureCacheManager).
import { statSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { AppPaths } from '../paths/app-paths-resolve';
import { KEY, latestProxyProfile, loadCacheIndex, saveCacheIndex, sizeOf, toPartPath } from './cache-index';
import { errorCode } from '../jobs/error-code';
import { sweepStaleFiles } from './cache-sweep';
import { createDerivedDirsMatcher } from './derived-dirs';
import { freeBytesAt } from './free-space';
import type { Entry } from './cache-index';

export { toPartPath };

export const DEFAULT_CACHE_LIMIT_BYTES = 20 * 1024 ** 3;
const PROFILE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const THUMBS_FILE = 'sprite-v2-160x90-1s.png'; // v2: fixed grid (shared/thumbnail-sprite.ts); v1 single-row sprites age out by LRU
const WAVEFORM_FILE = 'peaks-100ps-v1.bin';
type Scope = 'proxies' | 'all';
export interface CacheDeps {
  paths: Pick<AppPaths, 'cache' | 'proxies' | 'thumbs' | 'waveforms'>;
  limitBytes(): number;
  hasRunningJobs(): boolean;
  now?: () => number;
  /** Free bytes on the cache volume; default = statfs. */
  freeBytes?: (dir: string) => Promise<number>;
  log?: { warn(msg: string, meta?: Record<string, unknown>): void };
}
export interface DerivedLookup {
  proxyPath?: string;
  thumbsSpritePath?: string;
  waveformPath?: string;
}

export function createCacheManager(deps: CacheDeps) {
  const { paths } = deps;
  const now = deps.now ?? Date.now;
  const indexFile = join(paths.cache, 'cache-index.json');
  const entries = new Map<string, Entry>();
  const busy = new Map<string, number>();
  let queue: Promise<unknown> = Promise.resolve();
  const roots = [paths.proxies, paths.thumbs, paths.waveforms];

  for (const e of loadCacheIndex(indexFile)) entries.set(e.key, e);

  const assertKey = (key: string): void => {
    if (!KEY.test(key)) throw new Error('invalid cache key');
  };
  const persist = (): void => saveCacheIndex(paths.cache, indexFile, [...entries.values()], (err) => deps.log?.warn('cache index could not be written, LRU order will reset on the next start', { code: errorCode(err) }));
  const isDerivedPath = createDerivedDirsMatcher(roots);
  const measure = async (key: string): Promise<number> => (await Promise.all(roots.map((r) => sizeOf(join(r, key))))).reduce((a, b) => a + b, 0);
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const run = queue.then(job, job);
    queue = run.catch(() => undefined);
    return run;
  };
  async function scan(): Promise<void> {
    for (const root of roots) {
      for (const name of await readdir(root).catch(() => [])) {
        if (KEY.test(name) && !entries.has(name)) entries.set(name, { key: name, bytes: await measure(name), lastUsedAt: 0 }); // never seen: first to go
      }
    }
  }
  async function removeKey(key: string, only: string[] = roots): Promise<number> {
    let freed = 0;
    for (const root of only) {
      freed += await sizeOf(join(root, key));
      await rm(join(root, key), { recursive: true, force: true });
    }
    return freed;
  }
  const total = (): number => [...entries.values()].reduce((sum, e) => sum + e.bytes, 0);

  return {
    derivedPaths(key: string, profile: string): { proxy: string; thumbs: string; waveform: string } {
      assertKey(key);
      if (!PROFILE.test(profile)) throw new Error('invalid cache profile');
      const ext = profile.startsWith('audio-') ? 'm4a' : 'mp4';
      return { proxy: join(paths.proxies, key, `${profile}.${ext}`), thumbs: join(paths.thumbs, key, THUMBS_FILE), waveform: join(paths.waveforms, key, WAVEFORM_FILE) };
    },
    /** Existing derived files for the key (null = none) and a "used now" touch for the LRU. */
    lookup(key: string, profile: string): DerivedLookup | null {
      const p = this.derivedPaths(key, profile);
      const found: DerivedLookup = {};
      let bytes = 0;
      for (const [field, path] of [['proxyPath', p.proxy], ['thumbsSpritePath', p.thumbs], ['waveformPath', p.waveform]] as const) {
        try {
          const st = statSync(path);
          if (st.isFile()) {
            found[field] = path;
            bytes += st.size;
          }
        } catch {
          // not generated (yet)
        }
      }
      if (Object.keys(found).length === 0) return null;
      const entry = entries.get(key);
      if (entry) entry.lastUsedAt = now();
      else entries.set(key, { key, bytes, lastUsedAt: now() });
      return found;
    },
    /** Profile of the newest proxy on disk for the key, for callers that do not know the project fps (media:getDerived). */
    latestProfile(key: string): string | undefined {
      assertKey(key);
      return latestProxyProfile(paths.proxies, key);
    },
    isDerivedPath,
    /** False when the cache volume has less than `bytes` free. */
    async hasRoomFor(bytes: number): Promise<boolean> {
      return (await (deps.freeBytes ?? freeBytesAt)(paths.proxies)) >= bytes;
    },
    /** Startup: deletes `.part` and PCM temp files a crash left behind. Skipped while jobs run (they write such files). */
    sweepStale(): Promise<number> {
      return exclusive(() => (deps.hasRunningJobs() ? Promise.resolve(0) : sweepStaleFiles(roots, (key) => (busy.get(key) ?? 0) > 0)));
    },
    /** `bytes` = everything cached for the key now (see measure). */
    record(key: string, bytes: number): void {
      assertKey(key);
      entries.set(key, { key, bytes: Math.max(0, bytes), lastUsedAt: now() });
      persist();
    },
    measure(key: string): Promise<number> {
      assertKey(key);
      return measure(key);
    },
    /** Protects a key from eviction while a job writes into it. Call the returned function when the job ends. */
    acquire(key: string): () => void {
      assertKey(key);
      busy.set(key, (busy.get(key) ?? 0) + 1);
      return () => void busy.set(key, Math.max(0, (busy.get(key) ?? 1) - 1));
    },
    usage: (): { bytes: number; limitBytes: number } => ({ bytes: total(), limitBytes: deps.limitBytes() }),
    evictToLimit(): Promise<number> {
      return exclusive(async () => {
        await scan();
        let freed = 0;
        const oldestFirst = [...entries.values()].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
        for (const e of oldestFirst) {
          if (total() <= deps.limitBytes()) break;
          if ((busy.get(e.key) ?? 0) > 0) continue;
          freed += await removeKey(e.key);
          entries.delete(e.key);
        }
        persist();
        return freed;
      });
    },
    /** Never touches export-tmp: an export may start while this runs. Leftovers there go at startup (export-tmp-sweep.ts). */
    clear(scope: Scope): Promise<number> {
      return exclusive(async () => {
        await scan();
        let freed = 0;
        for (const e of [...entries.values()]) {
          if ((busy.get(e.key) ?? 0) > 0) continue;
          freed += await removeKey(e.key, scope === 'proxies' ? [paths.proxies] : roots);
          const left = await measure(e.key);
          if (left === 0) entries.delete(e.key);
          else e.bytes = left;
        }
        persist();
        return freed;
      });
    },
    /** cache:clear: refused while any job runs (a running job writes into the cache). */
    async tryClear(scope: Scope): Promise<Result<{ freedBytes: number }>> {
      if (deps.hasRunningJobs()) return fail('JOB_RUNNING', 'Wait for running jobs to finish before clearing the cache');
      return ok({ freedBytes: await this.clear(scope) });
    },
  };
}

export type CacheManager = ReturnType<typeof createCacheManager>;

let instance: CacheManager | null = null;
/** Called once at startup (media-ipc.ts). */
export function configureCacheManager(deps: CacheDeps): CacheManager {
  instance = createCacheManager(deps);
  return instance;
}
export function getCacheManager(): CacheManager {
  if (!instance) throw new Error('cache manager is not configured');
  return instance;
}
