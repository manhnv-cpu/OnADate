// media:ensureDerived / media:getDerived (the job planning is in derived-plan.ts). The assets come from the renderer, so
// only files it may read, whose bytes still match its fingerprint, get jobs; the probe that sizes the jobs is main's own.
import { fail, ok } from '@shared/app-error';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import { fingerprintKey } from '@shared/project/fingerprint-key';
import type { MediaAsset } from '@shared/project/project-types';
import type { Fps } from '@shared/time';
import { getCacheManager } from '../cache/cache-manager';
import { DiskFullError } from '../cache/free-space';
import { errorCode } from '../jobs/error-code';
import { JobQueueFullError } from '../jobs/job-errors';
import { log } from '../logging/logger';
import { resolveAllowed } from '../security/path-guard';
import { THUMB_INTERVAL_US, SAMPLES_PER_PEAK } from './derived-jobs';
import { ensureDerivedAsset, missing, rememberedProfile } from './derived-plan';
import type { DerivedTarget, JobRef } from './derived-plan';
import { computeFingerprint } from './fingerprint';
import { probeFile } from './probe';

export { ensureDerivedAsset };
export type { DerivedTarget, JobRef };

/**
 * media:ensureDerived. The assets come from the renderer: only files it may read, whose bytes still match its fingerprint, get jobs.
 * A refusal (queue full, disk full) for one asset does not drop the refs of the jobs already queued or stop the later assets; the call
 * fails only when it queued nothing at all and something was refused (the renderer then knows to retry).
 */
export async function ensureDerivedAssets(req: IpcChannels['media:ensureDerived']['req']): Promise<Result<IpcChannels['media:ensureDerived']['res']>> {
  const jobs: JobRef[] = [];
  let refusal: Result<never> | null = null;
  for (const asset of req.assets) {
    try {
      const target = await verifiedTarget(asset, req.projectFps);
      if (target) jobs.push(...(await ensureDerivedAsset(target)));
    } catch (err) {
      const refused = refusalOf(err);
      if (!refused || refused.ok) throw err;
      log.warn('ensureDerived: asset refused', { code: refused.error.code });
      refusal ??= refused;
    }
  }
  return refusal && jobs.length === 0 ? refusal : ok({ jobs });
}

function refusalOf(err: unknown): Result<never> | null {
  if (err instanceof JobQueueFullError) return fail('JOB_RUNNING', 'Too many jobs are waiting, try again when some have finished');
  if (err instanceof DiskFullError) return fail('DISK_FULL', 'There is not enough free disk space for the preview files');
  return null;
}

async function verifiedTarget(asset: MediaAsset, fps: Fps): Promise<DerivedTarget | null> {
  const path = resolveAllowed(asset.originalPath, 'read');
  if (path === null) return log.warn('ensureDerived: path is not readable by the renderer, skipped'), null;
  if (getCacheManager().isDerivedPath(path)) return log.warn('ensureDerived: a cache file is not a media source, skipped'), null;
  try {
    const key = await fingerprintKey(await computeFingerprint(path, asset.probe.durationUs));
    if (key !== (await fingerprintKey(asset.fingerprint))) return log.warn('ensureDerived: file changed since import, skipped'), null;
    const claimed = { key, kind: asset.kind, probe: asset.probe, fps };
    const need = missing(claimed);
    if (!need.proxy && !need.thumbnails && !need.waveform) return { assetId: asset.id, path, ...claimed }; // cached: nothing to probe or spawn
    const probed = await probeFile(path); // trusted duration/streams for the jobs, not the renderer's copy
    if (!probed.ok) return log.warn('ensureDerived: probe failed, skipped', { code: probed.error.code }), null;
    return { assetId: asset.id, path, key, kind: probed.data.kind, probe: probed.data.probe, fps };
  } catch (err) {
    log.warn('ensureDerived: file could not be read, skipped', { code: errorCode(err) });
    return null;
  }
}

/** media:getDerived: what the cache has for the file now (CACHE_MISS when nothing). Paths are always inside the cache folders. */
export function getDerivedFiles(req: IpcChannels['media:getDerived']['req']): Promise<Result<IpcChannels['media:getDerived']['res']>> {
  const cache = getCacheManager();
  // The profile this session asked for; only an asset nobody asked for yet (after a restart) falls back to the newest proxy on
  // disk. A requested profile that is not ready is a miss, never the other fps's proxy (review M5: preview would drift).
  const profile = rememberedProfile(req.assetId) ?? cache.latestProfile(req.fingerprintKey);
  const found = profile ? cache.lookup(req.fingerprintKey, profile) : null;
  if (!found) return Promise.resolve(fail('CACHE_MISS', 'Derived files are not ready yet'));
  return Promise.resolve(
    ok({
      ...(found.proxyPath ? { proxyPath: found.proxyPath } : {}),
      ...(found.thumbsSpritePath ? { thumbsSpritePath: found.thumbsSpritePath, thumbIntervalUs: THUMB_INTERVAL_US } : {}),
      ...(found.waveformPath ? { waveformPath: found.waveformPath, samplesPerPeak: SAMPLES_PER_PEAK } : {}),
    }),
  );
}
