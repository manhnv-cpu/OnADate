// media:relinkCheck / media:relinkSearch core (FR-003, AC-005, AC-006). A file is "the same media" when size and the head/tail
// SHA-256 match (fingerprint.ts) AND its probed duration equals the asset's (INDEX_STRATEGY: head/tail can collide for files
// that differ only in the middle). The search filters by size first, so only same-size files are ever hashed, and probes
// (spawns ffprobe) only a file whose hash matched. Deps are injectable so the unit test needs neither ffprobe nor the guard.
import { stat } from 'node:fs/promises';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { Fingerprint, MediaAsset } from '@shared/project/project-types';
import { getCacheManager } from '../cache/cache-manager';
import { errorCode } from '../jobs/error-code';
import { log } from '../logging/logger';
import { mapIoError } from '../project/io-errors';
import { allowRead, canonicalPath, resolveAllowed, takeSearchRoot } from '../security/path-guard';
import { computeFingerprint } from './fingerprint';
import { probeFile } from './probe';
import { overlapsCacheDirs } from './relink-cache-guard';
import { isInside, lstatDevice, walkFiles } from './relink-walk';
import type { WalkStats } from './relink-walk';

/** Bounds of one search (security audit P06 S-03). The file cap is the phase's 20,000; the rest keep a huge or hostile tree from pinning main. */
export const RELINK_LIMITS = { maxFiles: 20_000, maxDirs: 50_000, maxDepth: 32, deadlineMs: 120_000 };

export interface RelinkDeps {
  /** Canonical path when the renderer holds an EXACT read grant for it (a file picked in a dialog, or matched by a search), else null. */
  resolveRead(path: string): string | null;
  /** The canonical folder when `path` is a folder the user just picked (consumed: single use), else null. */
  takeSearchRoot(path: string): string | null;
  grantRead(canonical: string): string;
  /** Symlink-free form of `path` (null = unresolvable). */
  canonical(path: string): string | null;
  isDerivedPath(canonical: string): boolean;
  /** The folder is, holds, or lies inside a derived-media folder. */
  overlapsCache(root: string): boolean;
  dirDevice(path: string): Promise<number>;
  fingerprintOf(canonical: string, durationUs: number): Promise<Fingerprint>;
  probeDuration(canonical: string): Promise<Result<number>>;
  now(): number;
  limits: typeof RELINK_LIMITS;
}
type CheckResult = Result<{ match: true; candidateFingerprint: Fingerprint }>;
type SearchResult = Result<{ matches: { assetId: string; path: string }[]; unresolved: string[] }>;
/** What a search has done so far; shared with the backstop timer so a hung search can still be answered with its partial result. */
interface Progress {
  matches: { assetId: string; path: string }[];
  scanned: number;
  cancelled: boolean;
}

const sameBytes = (a: Fingerprint, b: Fingerprint): boolean => a.sizeBytes === b.sizeBytes && a.headTailSha256 === b.headTailSha256;
const notFound = (): Result<never> => fail('MEDIA_NOT_FOUND', 'The file could not be found', { reason: 'no-such-file' }); // missing and not-granted look the same

const deniedFolder = (reason: string): Result<never> => fail('IO_PERMISSION_DENIED', 'The chosen folder cannot be used', { reason });

export function createRelinkService(deps: RelinkDeps) {
  let searching = false; // one search at a time: a walk can occupy the libuv pool (audit S-03)

  async function checkRelinkCandidate(asset: MediaAsset, candidatePath: string): Promise<CheckResult> {
    const path = deps.resolveRead(candidatePath);
    if (path === null || deps.isDerivedPath(path)) return notFound(); // a cache file is never a user's source
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) return notFound();
    let hashed: Fingerprint;
    try {
      hashed = await deps.fingerprintOf(path, 0);
    } catch (err) {
      log.warn('relink: fingerprint failed', { code: errorCode(err) });
      return notFound();
    }
    const bytesMatch = sameBytes(asset.fingerprint, hashed);
    const probed = await deps.probeDuration(path);
    if (bytesMatch && !probed.ok) return probed; // same bytes but unreadable as media: not a mismatch, a probe error
    const candidateFingerprint: Fingerprint = { ...hashed, durationUs: probed.ok ? probed.data : 0 }; // 0 = unknown, never invented
    if (!bytesMatch || candidateFingerprint.durationUs !== asset.fingerprint.durationUs) {
      return fail('FINGERPRINT_MISMATCH', 'This file is not the media the project used', { candidateFingerprint });
    }
    return ok({ match: true, candidateFingerprint });
  }

  async function searchRelinkFolder(folder: string, assets: MediaAsset[]): Promise<SearchResult> {
    if (searching) return fail('JOB_RUNNING', 'Another folder search is still running'); // before the root is taken: it stays usable
    searching = true;
    const progress: Progress = { matches: [], scanned: 0, cancelled: false };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Backstop for a filesystem call that never settles (a stalled network mount): the soft deadline is only looked at between awaits.
    const hung = new Promise<'hung'>((resolve) => void (timer = setTimeout(() => resolve('hung'), deps.limits.deadlineMs)));
    const running = search(folder, assets, progress);
    running.catch(() => undefined); // an abandoned search that fails later must not become an unhandled rejection
    try {
      const outcome = await Promise.race([running, hung]);
      if (outcome !== 'hung') return outcome;
      progress.cancelled = true; // the abandoned search stops at its next step and never grants anything more
      log.warn('relink: search did not answer by the deadline and was ended');
      return finish(assets, progress, 'time');
    } finally {
      clearTimeout(timer);
      searching = false;
    }
  }

  async function search(folder: string, assets: MediaAsset[], progress: Progress): Promise<SearchResult> {
    const root = deps.takeSearchRoot(folder);
    if (root === null) return deniedFolder('not-granted');
    if (deps.overlapsCache(root)) return deniedFolder('cache-folder');
    const info = await stat(root).catch(() => null);
    if (!info?.isDirectory()) return deniedFolder('not-a-folder');

    const deadlineAt = deps.now() + deps.limits.deadlineMs;
    const expired = (): boolean => progress.cancelled || deps.now() >= deadlineAt;
    const stats: WalkStats = { stoppedBy: null };
    const pendingBySize = new Map<number, MediaAsset[]>();
    for (const a of assets) pendingBySize.set(a.fingerprint.sizeBytes, [...(pendingBySize.get(a.fingerprint.sizeBytes) ?? []), a]);
    try {
      for await (const file of walkFiles(root, { ...deps.limits, expired, dirDevice: deps.dirDevice }, stats)) {
        progress.scanned += 1;
        if (expired()) {
          stats.stoppedBy = 'time';
          break;
        }
        const sameSize = pendingBySize.get(file.sizeBytes);
        if (sameSize === undefined || deps.isDerivedPath(file.path)) continue; // size filter before hashing; a cache file is no source
        let hashed: Fingerprint;
        try {
          hashed = await deps.fingerprintOf(file.path, 0);
        } catch (err) {
          log.warn('relink: candidate not hashed', { code: errorCode(err) });
          continue;
        }
        if (progress.cancelled) break;
        const sameHash = sameSize.filter((a) => sameBytes(a.fingerprint, hashed));
        if (sameHash.length === 0) continue;
        const probed = await deps.probeDuration(file.path);
        if (progress.cancelled) break;
        if (!probed.ok) {
          log.warn('relink: candidate not probed', { code: probed.error.code });
          continue;
        }
        const granted = grantInside(root, file.path);
        if (granted === null) continue;
        for (const a of sameHash.filter((x) => x.fingerprint.durationUs === probed.data)) {
          progress.matches.push({ assetId: a.id, path: granted });
          sameSize.splice(sameSize.indexOf(a), 1);
        }
        if (sameSize.length === 0) pendingBySize.delete(file.sizeBytes);
        if (pendingBySize.size === 0) break;
      }
    } catch (err) {
      return mapIoError(err); // the chosen folder itself could not be read
    }
    return finish(assets, progress, stats.stoppedBy);
  }

  function finish(assets: MediaAsset[], progress: Progress, stoppedBy: WalkStats['stoppedBy']): SearchResult {
    const matches = [...progress.matches];
    const matched = new Set(matches.map((m) => m.assetId));
    const unresolved = assets.filter((a) => !matched.has(a.id)).map((a) => a.id);
    if (stoppedBy !== null && unresolved.length > 0) log.info('relink: search stopped early', { stoppedBy, scanned: progress.scanned, unresolved: unresolved.length });
    return ok({ matches, unresolved });
  }

  /** S-04: the grant goes to the path as the guard resolves it right now, and only when that is still inside the root. L2: one file failing never drops the rest. */
  function grantInside(root: string, path: string): string | null {
    const canonical = deps.canonical(path);
    if (canonical === null || !isInside(root, canonical)) {
      log.warn('relink: match outside the chosen folder skipped');
      return null;
    }
    try {
      return deps.grantRead(canonical);
    } catch (err) {
      log.warn('relink: match not granted', { code: errorCode(err) }); // vanished between the walk and the grant
      return null;
    }
  }

  return { checkRelinkCandidate, searchRelinkFolder };
}

const live = createRelinkService({
  resolveRead: (p) => resolveAllowed(p, 'read'),
  takeSearchRoot,
  grantRead: allowRead,
  canonical: canonicalPath,
  isDerivedPath: (p) => getCacheManager().isDerivedPath(p),
  overlapsCache: (root) => overlapsCacheDirs(root, (key, profile) => getCacheManager().derivedPaths(key, profile), canonicalPath),
  dirDevice: lstatDevice,
  fingerprintOf: computeFingerprint,
  probeDuration: async (p) => {
    const r = await probeFile(p);
    return r.ok ? ok(r.data.probe.durationUs) : r;
  },
  now: Date.now,
  limits: RELINK_LIMITS,
});
export const { checkRelinkCandidate, searchRelinkFolder } = live;
