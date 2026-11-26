// Renderer state of the bin that is not part of the project file: running derived jobs (progress per asset), a busy flag
// while an import runs, and notices (errors the user should see). Events come from main (job:progress/done/failed).
import { useSyncExternalStore } from 'react';
import type { IpcChannels } from '@shared/ipc-contract';
import { api } from '../../api';
import { reduceJobEvent } from './media-bin-model';
import type { JobView, Notice } from './media-bin-model';

export type NoticeEntry = Notice & { id: number };
export interface MediaBinState {
  jobs: ReadonlyMap<string, JobView>;
  notices: readonly NoticeEntry[];
  busy: boolean;
}

const MAX_NOTICES = 20;
let state: MediaBinState = { jobs: new Map(), notices: [], busy: false };
let seq = 0;
const listeners = new Set<() => void>();
const set = (next: Partial<MediaBinState>): void => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

export function pushNotice(n: Notice): void {
  seq += 1;
  set({ notices: [...state.notices, { ...n, id: seq }].slice(-MAX_NOTICES) });
}
export const dismissNotice = (id: number): void => set({ notices: state.notices.filter((n) => n.id !== id) });
export const setBusy = (busy: boolean): void => set({ busy });

/** Shows the bar at 0 right away; the first job:progress takes over. */
export function trackJobs(refs: IpcChannels['media:import']['res']['jobs']): void {
  const jobs = new Map(state.jobs);
  for (const r of refs) if (!jobs.has(r.jobId)) jobs.set(r.jobId, { jobId: r.jobId, kind: r.kind, assetId: r.assetId, ratio: 0 });
  set({ jobs });
}

/** Subscribes to job events. Returns the unsubscribe function (React effect cleanup). */
export function startMediaBinListener(): () => void {
  const apply = (r: { jobs: ReadonlyMap<string, JobView>; notice?: Notice }): void => {
    set({ jobs: r.jobs });
    if (r.notice) pushNotice(r.notice);
  };
  const offs = [
    api.on('job:progress', (p) => apply(reduceJobEvent(state.jobs, 'job:progress', p))),
    api.on('job:done', (p) => apply(reduceJobEvent(state.jobs, 'job:done', p))),
    api.on('job:failed', (p) => apply(reduceJobEvent(state.jobs, 'job:failed', p))),
  ];
  return () => offs.forEach((off) => off());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** `sel` must return a stable value. */
export function useMediaBin<T>(sel: (s: MediaBinState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state));
}
