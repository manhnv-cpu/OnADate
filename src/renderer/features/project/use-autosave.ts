import { useEffect } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import { api } from '../../api';
import { projectStore } from '../../state/project-store';
import { createAutosaveScheduler } from './autosave-scheduler';
import { projectUi } from './project-ui-store';

const DEFAULT_INTERVAL_MS = 20_000;

/** Autosaves the open project through project:autosave on the schedule of autosave-scheduler.ts (interval from settings). */
export function useAutosave(): void {
  useEffect(() => {
    let lastSaved: ProjectV1 | null = null;
    const scheduler = createAutosaveScheduler({
      intervalMs: async () => {
        const r = await api.invoke('settings:get', {});
        return r.ok ? r.data.autosaveIntervalSec * 1000 : DEFAULT_INTERVAL_MS;
      },
      hasPending: () => {
        const s = projectStore.getState();
        return s.project !== null && s.dirty && s.project !== lastSaved;
      },
      save: async () => {
        const s = projectStore.getState();
        const snapshot = s.project;
        if (!snapshot || !s.dirty) return true;
        const r = await api.invoke('project:autosave', { project: snapshot, originalPath: s.path });
        if (!r.ok) {
          projectUi.set({ autosaveFailed: true });
          return false;
        }
        lastSaved = snapshot; // identity, not equality: an edit made during the call is a different object and stays pending
        projectUi.set({ lastAutosaveAt: r.data.savedAt, autosaveFailed: false });
        return true;
      },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
    });
    const unsubscribe = projectStore.subscribe(() => scheduler.notifyChange());
    scheduler.notifyChange();
    return () => {
      unsubscribe();
      scheduler.dispose();
    };
  }, []);
}
