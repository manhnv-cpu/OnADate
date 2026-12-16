// media:import. Each path must already carry a read grant (dialog pick or drop). Files are probed in parallel (4 at a
// time); one bad file never stops the others (AC-009). Every error handed back is code + fixed message + details.reason.
import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { dirname, relative, sep } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { AppError, IpcChannels, Result } from '@shared/ipc-contract';
import { fingerprintKey } from '@shared/project/fingerprint-key';
import type { MediaAsset } from '@shared/project/project-types';
import { getCacheManager } from '../cache/cache-manager';
import { log } from '../logging/logger';
import { resolveAllowed } from '../security/path-guard';
import { ensureDerivedAsset } from './derived-service';
import type { JobRef } from './derived-service';
import { computeFingerprint } from './fingerprint';
import { probeFile } from './probe';

type Req = IpcChannels['media:import']['req'];
type Res = IpcChannels['media:import']['res'];
const PARALLEL_PROBES = 4;
const notFound = (): AppError => {
  const r = fail('MEDIA_NOT_FOUND', 'The file could not be found', { reason: 'no-such-file' }); // missing and not-granted look the same
  if (r.ok) throw new Error('unreachable');
  return r.error;
};

export interface ImportFileOptions {
  /** True for a file inside the app's derived caches (never a user's source). Default: no path is derived, for callers with no cache (beto-cli). */
  isDerivedPath?: (canonical: string) => boolean;
}

/** One file: grant check, probe, fingerprint. The app's `media:import` and beto-cli `import` both go through here, so an asset is identical except its id. */
export async function importMediaFile(path: string, projectPath: string | undefined, options: ImportFileOptions = {}): Promise<Result<MediaAsset>> {
  const isDerivedPath = options.isDerivedPath ?? ((): boolean => false);
  const canonical = resolveAllowed(path, 'read');
  if (canonical === null || isDerivedPath(canonical)) return { ok: false, error: notFound() }; // a cache file is never a user's source
  const info = await stat(canonical).catch(() => null);
  if (!info?.isFile()) return { ok: false, error: notFound() };
  const probed = await probeFile(canonical);
  if (!probed.ok) return probed;
  let fingerprint: MediaAsset['fingerprint'];
  try {
    fingerprint = await computeFingerprint(canonical, probed.data.probe.durationUs);
  } catch (err) {
    log.warn('import: fingerprint failed', { code: (err as NodeJS.ErrnoException).code ?? 'unknown' });
    return { ok: false, error: notFound() };
  }
  const relativePath = projectPath ? relative(dirname(projectPath), canonical).split(sep).join('/') : null;
  return ok({ id: randomUUID(), kind: probed.data.kind, originalPath: canonical, relativePath, fingerprint, probe: probed.data.probe });
}

export async function importMedia(req: Req): Promise<Result<Res>> {
  const importOne = (path: string, projectPath: string | undefined): Promise<Result<MediaAsset>> =>
    importMediaFile(path, projectPath, { isDerivedPath: (p) => getCacheManager().isDerivedPath(p) });
  const results: Result<MediaAsset>[] = new Array(req.paths.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let i = next++; i < req.paths.length; i = next++) results[i] = await importOne(req.paths[i] ?? '', req.projectPath);
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_PROBES, req.paths.length) }, worker));

  const assets: MediaAsset[] = [];
  const failed: Res['failed'] = [];
  const jobs: JobRef[] = [];
  for (const [i, r] of results.entries()) {
    if (!r?.ok) {
      failed.push({ path: req.paths[i] ?? '', error: r?.error ?? notFound() });
      continue;
    }
    assets.push(r.data);
    try {
      const key = await fingerprintKey(r.data.fingerprint);
      jobs.push(...(await ensureDerivedAsset({ assetId: r.data.id, path: r.data.originalPath, key, kind: r.data.kind, probe: r.data.probe, fps: req.projectFps })));
    } catch (err) {
      log.error('import: could not queue derived jobs', { reason: err instanceof Error ? err.name : 'unknown' }); // the asset itself is fine; ensureDerived can be asked again
    }
  }
  return ok({ assets, failed, jobs });
}
