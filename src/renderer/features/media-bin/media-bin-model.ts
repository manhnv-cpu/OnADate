// Pure helpers of the media bin: labels, badges and the reducer that turns job events into per-asset progress.
import type { ErrorCode, IpcEvents, JobId, JobKind } from '@shared/ipc-contract';
import type { MediaAsset } from '@shared/project/project-types';

export interface JobView {
  jobId: JobId;
  kind: JobKind;
  assetId: string;
  ratio: number;
}
export type Notice =
  | { kind: 'no-project' }
  | { kind: 'skipped'; count: number }
  | { kind: 'error'; code: ErrorCode }
  | { kind: 'import-failed'; name: string; code: ErrorCode; reason?: string }
  | { kind: 'job-failed'; assetId: string; code: ErrorCode; jobKind: JobKind };
export interface Reduced {
  jobs: ReadonlyMap<string, JobView>;
  notice?: Notice;
}

export function formatDuration(us: number): string {
  const total = Number.isFinite(us) && us > 0 ? Math.floor(us / 1_000_000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export const baseName = (path: string): string => path.split('/').filter(Boolean).at(-1) ?? path;

export function assetBadges(a: MediaAsset): string[] {
  if (a.kind === 'audio') return ['AUDIO'];
  if (a.kind === 'image') return ['IMAGE']; // a picture has no VFR, and its size is no reason for a 4K badge
  const badges: string[] = [];
  if (Math.max(a.probe.width ?? 0, a.probe.height ?? 0) >= 3840) badges.push('4K');
  if (a.probe.isVfr) badges.push('VFR');
  return badges;
}

/** The job to show for an asset: the one that has made the most progress (they run proxy -> thumbnails/waveform). */
export function assetProgress(jobs: ReadonlyMap<string, JobView>, assetId: string): JobView | undefined {
  let best: JobView | undefined;
  for (const j of jobs.values()) if (j.assetId === assetId && (!best || j.ratio >= best.ratio)) best = j;
  return best;
}

export function reduceJobEvent(jobs: ReadonlyMap<string, JobView>, name: 'job:progress', p: IpcEvents['job:progress']): Reduced;
export function reduceJobEvent(jobs: ReadonlyMap<string, JobView>, name: 'job:done', p: IpcEvents['job:done']): Reduced;
export function reduceJobEvent(jobs: ReadonlyMap<string, JobView>, name: 'job:failed', p: IpcEvents['job:failed']): Reduced;
export function reduceJobEvent(jobs: ReadonlyMap<string, JobView>, name: 'job:progress' | 'job:done' | 'job:failed', p: IpcEvents['job:progress'] | IpcEvents['job:done'] | IpcEvents['job:failed']): Reduced {
  if (p.kind === 'export' || p.assetId === undefined) return { jobs }; // exports belong to the export panel
  const next = new Map(jobs);
  if (name === 'job:progress' && 'ratio' in p) {
    next.set(p.jobId, { jobId: p.jobId, kind: p.kind, assetId: p.assetId, ratio: Math.min(1, Math.max(0, p.ratio)) });
    return { jobs: next };
  }
  next.delete(p.jobId);
  if (name === 'job:failed' && 'error' in p && p.error.code !== 'JOB_CANCELLED') {
    return { jobs: next, notice: { kind: 'job-failed', assetId: p.assetId, code: p.error.code, jobKind: p.kind } };
  }
  return { jobs: next };
}
