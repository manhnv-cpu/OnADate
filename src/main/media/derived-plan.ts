// Turns "this asset needs a proxy, a sprite, a waveform" into jobs, once: cached files => no job and no process; a job
// already running for the same file+profile => its id is returned again. Thumbnails and waveform are made from the proxy
// (AC-010), so they are queued when the proxy job succeeds.
import { mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { JobId, JobKind } from '@shared/ipc-contract';
import type { MediaAsset, MediaProbe } from '@shared/project/project-types';
import type { Fps } from '@shared/time';
import { getCacheManager, toPartPath } from '../cache/cache-manager';
import { DiskFullError } from '../cache/free-space';
import { errorCode } from '../jobs/error-code';
import { getJobRunner } from '../jobs/job-runner';
import type { JobSpec } from '../jobs/job-runner';
import { log } from '../logging/logger';
import { proxyArgs, proxyOutputCap, proxyProfile, thumbnailArgs, waveformArgs, waveformPcmCap } from './derived-jobs';
import { writePeaksFromPcm } from './waveform-peaks';

export type JobRef = { assetId: string; jobId: JobId; kind: JobKind };
export interface DerivedTarget {
  assetId: string;
  path: string; // canonical, allowed
  key: string;
  /** An image (T-111) gets no derived file: preview shows the original picture (phase 05), it has no sound and needs no sprite. */
  kind: MediaAsset['kind'];
  probe: MediaProbe;
  fps: Fps;
}

const profiles = new Map<string, string>(); // assetId -> proxy profile last requested, for media:getDerived (its request has no fps)
const pending = new Map<string, JobRef>(); // slot -> the job that will produce it; removed when that job settles (audit S-06)
const MAX_REMEMBERED = 5000;

/** Jobs this module is waiting on (diagnostics and tests: the map must shrink when jobs settle, audit S-06). */
export const pendingJobCount = (): number => pending.size;

/** Proxy profile last requested for the asset in this session (undefined after a restart or for an unknown asset). */
export const rememberedProfile = (assetId: string): string | undefined => profiles.get(assetId);

export function missing(t: Pick<DerivedTarget, 'key' | 'kind' | 'probe' | 'fps'>) {
  if (t.kind === 'image') return { proxy: false, thumbnails: false, waveform: false };
  const have = getCacheManager().lookup(t.key, proxyProfile(t.kind, t.fps)) ?? {};
  return { proxy: !have.proxyPath, thumbnails: t.kind === 'video' && !have.thumbsSpritePath, waveform: t.probe.hasAudio && !have.waveformPath };
}

/** Queues what is missing for one asset whose file and probe the caller already verified. Returns the jobs that now cover it. Throws JobQueueFullError / DiskFullError when it must refuse. */
export async function ensureDerivedAsset(t: DerivedTarget): Promise<JobRef[]> {
  const kind = t.kind;
  if (kind === 'image') return []; // no proxy, sprite or waveform for a picture (missing() agrees)
  const cache = getCacheManager();
  const runner = getJobRunner();
  const profile = proxyProfile(kind, t.fps);
  if (profiles.size >= MAX_REMEMBERED) profiles.clear();
  profiles.set(t.assetId, profile);
  const need = missing(t);
  if (!need.proxy && !need.thumbnails && !need.waveform) return [];
  const files = cache.derivedPaths(t.key, profile);
  const alive = (id: JobId): boolean => runner.list().some((j) => j.jobId === id);
  // The sprite and the waveform are per key (the same files whatever the project fps), only the proxy is per profile
  const slot = (kind: JobKind): string => (kind === 'proxy' ? `${t.key}|${profile}|proxy` : `${t.key}|${kind}`);
  const refs: JobRef[] = [];

  const queue = (kind: JobKind, spec: Omit<JobSpec, 'kind' | 'assetId' | 'bin' | 'onSettled'>): void => {
    const existing = pending.get(slot(kind));
    if (existing && alive(existing.jobId)) return void refs.push(existing);
    for (const dir of new Set([dirname(files.proxy), dirname(files.thumbs), dirname(files.waveform)])) mkdirSync(dir, { recursive: true });
    const release = cache.acquire(t.key);
    try {
      const settled = (): void => {
        release();
        if (pending.get(slot(kind))?.jobId === ref.jobId) pending.delete(slot(kind));
      };
      const jobId = runner.enqueue({ ...spec, kind, assetId: t.assetId, bin: 'ffmpeg', onSettled: settled });
      const ref = { assetId: t.assetId, jobId, kind };
      pending.set(slot(kind), ref);
      refs.push(ref);
    } catch (err) {
      release();
      throw err;
    }
  };
  const stored = async (): Promise<void> => {
    cache.record(t.key, await cache.measure(t.key));
    void cache.evictToLimit().catch((err: unknown) => log.warn('cache eviction failed', { code: errorCode(err) }));
  };
  const followUps = (): void => {
    const now = missing(t); // not `need`: another fps may have produced the sprite or the waveform while this proxy ran
    const durationUs = t.probe.durationUs;
    if (now.thumbnails) {
      const part = toPartPath(files.thumbs);
      queue('thumbnails', { args: thumbnailArgs({ inputPath: files.proxy, outputPath: part, durationUs }), durationUs, partPath: part, outputPath: files.thumbs, onSuccess: async () => (await stored(), { outputPath: files.thumbs }) });
    }
    if (now.waveform) {
      const pcm = join(dirname(files.waveform), 'waveform.pcm.tmp');
      const onSuccess = async (): Promise<{ outputPath: string }> => {
        await writePeaksFromPcm(pcm, files.waveform);
        await rm(pcm, { force: true }); // before measuring: the temp file is not part of the cached entry
        await stored();
        return { outputPath: files.waveform };
      };
      queue('waveform', { args: waveformArgs({ inputPath: files.proxy, pcmPath: pcm, durationUs }), durationUs, tempPaths: [pcm], outputCap: { path: pcm, bytes: waveformPcmCap(durationUs) }, needsFreeBytes: waveformPcmCap(durationUs), onSuccess });
    }
  };

  if (!need.proxy) {
    try {
      followUps();
    } catch (err) {
      if (refs.length === 0) throw err; // nothing queued: the caller must hear the refusal; otherwise the queued jobs' refs are kept
      log.warn('derived: some follow-up jobs were refused', { code: errorCode(err) });
    }
    return refs;
  }
  const inFlight = pending.get(slot('proxy'));
  if (inFlight && alive(inFlight.jobId)) return [inFlight]; // thumbnails/waveform follow it
  const cap = proxyOutputCap(t.probe.durationUs);
  const needFree = Math.ceil(cap / 2); // a real proxy is about a third of the cap
  if (!(await cache.hasRoomFor(needFree))) throw new DiskFullError(); // asked again when the job starts (needsFreeBytes)
  const part = toPartPath(files.proxy);
  queue('proxy', {
    args: proxyArgs({ inputPath: t.path, outputPath: part, kind, probe: t.probe, fps: t.fps }),
    durationUs: t.probe.durationUs,
    partPath: part,
    outputPath: files.proxy,
    outputCap: { path: part, bytes: cap },
    needsFreeBytes: needFree,
    onSuccess: async () => {
      await stored();
      try {
        followUps();
      } catch (err) {
        // the proxy is already renamed and recorded: a follow-up the runner refuses (queue full, quitting) is not its failure
        log.warn('derived: follow-up jobs after the proxy were refused', { code: errorCode(err) });
      }
      return { outputPath: files.proxy };
    },
  });
  return refs;
}
