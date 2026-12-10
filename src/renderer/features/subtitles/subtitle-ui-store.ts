// UI-only state of the subtitle feature: the last import/export result (shown at the top of the subtitle inspector, for its own track
// only) and whether an import/export is running (a second click is ignored meanwhile, UI review M6). Not project data.
// Same useSyncExternalStore pattern as export-ui-store.ts.
import { useSyncExternalStore } from 'react';
import type { SubtitleNotice } from './subtitle-messages';

export type SubtitleBusy = 'import' | 'export' | null;
export interface SubtitleUiState {
  notice: SubtitleNotice | null;
  busy: SubtitleBusy;
}

export function createSubtitleUi() {
  let state: SubtitleUiState = { notice: null, busy: null };
  const listeners = new Set<() => void>();
  return {
    get: (): SubtitleUiState => state,
    set(patch: Partial<SubtitleUiState>): void {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void): () => void {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}
export type SubtitleUi = ReturnType<typeof createSubtitleUi>;
export const subtitleUi: SubtitleUi = createSubtitleUi();

export function useSubtitleUi<T>(sel: (s: SubtitleUiState) => T): T {
  return useSyncExternalStore(subtitleUi.subscribe, () => sel(subtitleUi.get()));
}
