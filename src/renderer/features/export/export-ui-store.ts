// UI-only state of the export dialog and of the export run in progress. Not project data (the project keeps only `lastExport`).
// Same useSyncExternalStore pattern as relink-ui-store.ts.
import { useSyncExternalStore } from 'react';
import type { LastExport } from '@shared/project/project-types';
import { IDLE_RUN } from './export-model';
import type { ExportRun } from './export-model';

export interface ExportUiState {
  open: boolean;
  /** The dialog's choices, edited while the form shows. */
  settings: LastExport;
  run: ExportRun;
  /** Output path waiting for the "replace it?" answer (EXPORT_OUTPUT_EXISTS / exists). */
  confirmOverwrite: string | null;
  /** The choices the running export was started with: what `lastExport` becomes when it finishes. */
  startedWith: LastExport | null;
  /** True from the click on "Xuất" until export:start answered (the dialog and the save panel are open meanwhile). */
  starting: boolean;
}

export function createExportUi() {
  let state: ExportUiState = { open: false, settings: { presetId: '1080p', quality: 1, burnSubtitles: true }, run: IDLE_RUN, confirmOverwrite: null, startedWith: null, starting: false };
  const listeners = new Set<() => void>();
  return {
    get: (): ExportUiState => state,
    set(patch: Partial<ExportUiState>): void {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void): () => void {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}
export type ExportUi = ReturnType<typeof createExportUi>;

export const exportUi: ExportUi = createExportUi();

export function useExportUi<T>(sel: (s: ExportUiState) => T): T {
  return useSyncExternalStore(exportUi.subscribe, () => sel(exportUi.get()));
}
