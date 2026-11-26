// UI-only state of the relink dialog (busy flag, last message, files waiting for the second confirmation). Not project data:
// the project and its missing-asset list live in state/project-store.ts and project-ui-store.ts. Same store pattern as the others.
import { useSyncExternalStore } from 'react';
import type { ErrorCode } from '@shared/ipc-contract';

export type RelinkNotice = { kind: 'folder-result'; found: number; unresolved: number } | { kind: 'error'; code: ErrorCode };

export interface RelinkUiState {
  busy: boolean;
  notice: RelinkNotice | null;
  /** assetId -> path of the picked file whose fingerprint differs; relinks only after "Vẫn dùng file này" (AC-006). */
  mismatch: Record<string, string>;
  /** Assets the last folder search did not find. */
  unresolved: string[];
}

export function createRelinkUi() {
  let state: RelinkUiState = { busy: false, notice: null, mismatch: {}, unresolved: [] };
  const listeners = new Set<() => void>();
  return {
    get: (): RelinkUiState => state,
    set(patch: Partial<RelinkUiState>): void {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void): () => void {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}
export type RelinkUi = ReturnType<typeof createRelinkUi>;

export const relinkUi: RelinkUi = createRelinkUi();

export function useRelinkUi<T>(sel: (s: RelinkUiState) => T): T {
  return useSyncExternalStore(relinkUi.subscribe, () => sel(relinkUi.get()));
}
