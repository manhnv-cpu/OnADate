// UI-only state of the project feature (dialogs, recovery list, recent list, last error). Not project data: the project
// itself lives in state/project-store.ts. Same useSyncExternalStore pattern as the other stores.
import { useSyncExternalStore } from 'react';
import type { IpcChannels } from '@shared/ipc-contract';
import type { RecentProject } from '@shared/project/project-types';

export type RecoveryItem = IpcChannels['project:listRecovery']['res']['items'][number];
export type Decision = 'save' | 'discard' | 'cancel';

export interface ProjectUiState {
  /** false until the first recovery/recent lookup finished, so the start screen does not flash before a recovery prompt. */
  ready: boolean;
  newDialogOpen: boolean;
  recovery: RecoveryItem[];
  recent: RecentProject[];
  /** Pending "Lưu / Bỏ / Huỷ" question; resolved by CloseGuardDialog. */
  decision: ((d: Decision) => void) | null;
  /** Project whose autosave is deleted once the action that replaces it succeeded ("Bỏ" must not delete it earlier, M3). */
  pendingDiscardId: string | null;
  error: string | null;
  missingAssetIds: string[];
  lastAutosaveAt: string | null;
  autosaveFailed: boolean;
}

const initial: ProjectUiState = { ready: false, newDialogOpen: false, recovery: [], recent: [], decision: null, pendingDiscardId: null, error: null, missingAssetIds: [], lastAutosaveAt: null, autosaveFailed: false };
let state = initial;
const listeners = new Set<() => void>();

export const projectUi = {
  get: (): ProjectUiState => state,
  set(patch: Partial<ProjectUiState>): void {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  /** Asks the user; a second question while one is open is answered "cancel" so the first stays authoritative. */
  ask(): Promise<Decision> {
    if (state.decision) return Promise.resolve('cancel');
    return new Promise<Decision>((resolve) => {
      projectUi.set({
        decision: (d) => {
          projectUi.set({ decision: null });
          resolve(d);
        },
      });
    });
  },
};

/** Relink resolved these assets (P06): they are no longer missing, so the relink dialog drops them. */
export function markAssetsFound(ids: string[]): void {
  projectUi.set({ missingAssetIds: state.missingAssetIds.filter((id) => !ids.includes(id)) });
}

export function useProjectUi<T>(sel: (s: ProjectUiState) => T): T {
  return useSyncExternalStore(projectUi.subscribe, () => sel(state));
}
