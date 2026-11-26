// UI-only state of the timeline (zoom, snap, ripple, last notice). Not project data: that lives in state/project-store.ts.
// Same useSyncExternalStore pattern as the other stores; kept outside React so toolbar actions and key handlers can read it.
import { useSyncExternalStore } from 'react';
import { DEFAULT_PX_PER_SECOND } from './timeline-geometry';

export interface TimelineNotice {
  /** i18n key, e.g. "timeline.notice.locked". */
  key: string;
  params?: Record<string, string | number>;
}
export interface TimelineUiState {
  pxPerSecond: number;
  snapEnabled: boolean;
  rippleEnabled: boolean;
  notice: TimelineNotice | null;
}

let state: TimelineUiState = { pxPerSecond: DEFAULT_PX_PER_SECOND, snapEnabled: true, rippleEnabled: false, notice: null };
const listeners = new Set<() => void>();

export const timelineUi = {
  get: (): TimelineUiState => state,
  set(patch: Partial<TimelineUiState>): void {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

/** `sel` must return a stable value (a primitive or an existing object). */
export function useTimelineUi<T>(sel: (s: TimelineUiState) => T): T {
  return useSyncExternalStore(timelineUi.subscribe, () => sel(state));
}
