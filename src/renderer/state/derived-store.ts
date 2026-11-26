// Cache-derived media info (proxy, thumbnail sprite, waveform) per asset, as beto-media URLs the renderer can load.
// Filled by media:getDerived and refreshed whenever main reports a finished job (job:done).
import { useSyncExternalStore } from 'react';
import type { AppError, IpcChannels } from '@shared/ipc-contract';
import type { MediaAsset } from '@shared/project/project-types';
import { fingerprintKey } from '@shared/project/fingerprint-key';
import { toMediaUrl } from '@shared/media-url';
import { api } from '../api';

export interface DerivedInfo {
  proxyUrl?: string;
  thumbsSpriteUrl?: string;
  thumbIntervalUs?: number;
  waveformUrl?: string;
  samplesPerPeak?: number;
  /** The last refresh failed for a reason other than "nothing generated yet"; the URLs above are from the last good read. */
  error?: { code: AppError['code']; message: string };
}

let derived: ReadonlyMap<string, DerivedInfo> = new Map();
const listeners = new Set<() => void>();
/** Most recently used assets whose job:done events still trigger a refresh (insertion order = recency). */
export const KNOWN_ASSETS_LIMIT = 300;
const known = new Map<string, MediaAsset>();
/** Newest request number per asset: an answer from an older request must not overwrite a newer one (L6). */
const latestRequest = new Map<string, number>();
let requestSeq = 0;

function set(assetId: string, info: DerivedInfo | undefined): void {
  const next = new Map(derived);
  if (info) next.set(assetId, info);
  else next.delete(assetId);
  derived = next;
  listeners.forEach((l) => l());
}

/** LRU: re-inserting moves the asset to the end of the Map; the front (least recently used) is evicted over the limit. */
function remember(asset: MediaAsset): void {
  known.delete(asset.id);
  known.set(asset.id, asset);
  if (known.size > KNOWN_ASSETS_LIMIT) {
    const oldest = known.keys().next();
    if (!oldest.done) {
      known.delete(oldest.value);
      latestRequest.delete(oldest.value);
    }
  }
}

function infoFrom(d: IpcChannels['media:getDerived']['res']): DerivedInfo {
  const info: DerivedInfo = {};
  if (d.proxyPath) info.proxyUrl = toMediaUrl(d.proxyPath);
  if (d.thumbsSpritePath) info.thumbsSpriteUrl = toMediaUrl(d.thumbsSpritePath);
  if (d.thumbIntervalUs !== undefined) info.thumbIntervalUs = d.thumbIntervalUs;
  if (d.waveformPath) info.waveformUrl = toMediaUrl(d.waveformPath);
  if (d.samplesPerPeak !== undefined) info.samplesPerPeak = d.samplesPerPeak;
  return info;
}

function setError(assetId: string, code: AppError['code'], message: string): void {
  set(assetId, { ...derived.get(assetId), error: { code, message } });
}

/** Never rejects: callers run it as `void refreshOne(...)` from an event handler. */
async function refreshOne(asset: MediaAsset): Promise<void> {
  remember(asset);
  const mine = ++requestSeq;
  latestRequest.set(asset.id, mine);
  const stale = (): boolean => latestRequest.get(asset.id) !== mine;
  try {
    const result = await api.invoke('media:getDerived', { assetId: asset.id, fingerprintKey: await fingerprintKey(asset.fingerprint) });
    if (stale()) return;
    if (!result.ok) {
      // CACHE_MISS is the only "nothing generated yet"; anything else must stay visible instead of looking like an empty cache.
      if (result.error.code === 'CACHE_MISS') return set(asset.id, undefined);
      return setError(asset.id, result.error.code, result.error.message);
    }
    set(asset.id, infoFrom(result.data));
  } catch (err) {
    if (stale()) return;
    setError(asset.id, 'INTERNAL', err instanceof Error ? err.message : 'derived refresh failed');
  }
}

export async function refreshDerived(assets: MediaAsset[]): Promise<void> {
  await Promise.all(assets.map(refreshOne));
}

/** Call once at startup: re-reads an asset's derived files when one of its jobs finishes. */
export function startDerivedListener(): () => void {
  return api.on('job:done', (e) => {
    const asset = e.assetId ? known.get(e.assetId) : undefined; // refreshOne re-ranks it as recently used
    if (asset && e.kind !== 'export') void refreshOne(asset);
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function getDerived(assetId: string): DerivedInfo | undefined {
  return derived.get(assetId);
}

export function useDerived(assetId: string): DerivedInfo | undefined {
  return useSyncExternalStore(subscribe, () => getDerived(assetId));
}
