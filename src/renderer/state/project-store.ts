// Project state + undo/redo. Own store (useSyncExternalStore) with immer patches: each command stores only its patches,
// so 200 history steps of a 200-clip project stay small (plan D3). Commands that break a project constraint are rejected.
import { useSyncExternalStore } from 'react';
import { applyPatches, enablePatches, produceWithPatches } from 'immer';
import type { Draft, Patch } from 'immer';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import type { ProjectV1 } from '@shared/project/project-types';

enablePatches();

export const HISTORY_LIMIT = 200;

export interface EditCommand {
  label: string;
  run(draft: Draft<ProjectV1>): void;
}
export interface Selection {
  kind: 'clip' | 'textOverlay' | 'subtitleCue' | 'transition' | 'track';
  id: string;
}
export interface ProjectState {
  project: ProjectV1 | null;
  path: string | null;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  selection: Selection | null;
  revision: number;
}
/**
 * A position in the undo history, taken with getCursor() and handed back to markSaved(). Treat it as opaque: `epoch`
 * changes on every load/close (a token from another project never matches), `id` names the history entry reached.
 */
export interface HistoryCursor {
  readonly epoch: number;
  readonly id: number;
}
interface HistoryEntry {
  id: number;
  label: string;
  patches: Patch[];
  inverse: Patch[];
}

const sameCursor = (a: HistoryCursor, b: HistoryCursor): boolean => a.epoch === b.epoch && a.id === b.id;

function selectionExists(p: ProjectV1, s: Selection): boolean {
  const lists: Record<Selection['kind'], { id: string }[]> = {
    clip: p.clips,
    textOverlay: p.textOverlays,
    subtitleCue: p.subtitleCues,
    transition: p.transitions,
    track: p.tracks,
  };
  return lists[s.kind].some((e) => e.id === s.id);
}

export function createProjectStore() {
  let project: ProjectV1 | null = null;
  let path: string | null = null;
  let selection: Selection | null = null;
  let past: HistoryEntry[] = [];
  let future: HistoryEntry[] = [];
  let seq = 0;
  let baseId = 0; // id of the last history entry that fell off the cap (0 = freshly loaded)
  let epoch = 0;
  let savedCursor: HistoryCursor = { epoch, id: 0 };
  let revision = 0;
  const listeners = new Set<() => void>();

  const cursor = (): HistoryCursor => ({ epoch, id: past[past.length - 1]?.id ?? baseId });
  const build = (): ProjectState => ({
    project,
    path,
    dirty: project !== null && !sameCursor(cursor(), savedCursor),
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    selection,
    revision,
  });
  let state = build();
  const commit = (): void => {
    revision += 1;
    if (selection && (!project || !selectionExists(project, selection))) selection = null;
    state = build();
    listeners.forEach((l) => l());
  };

  return {
    getState: (): ProjectState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    load(p: ProjectV1, filePath: string | null): void {
      project = p;
      path = filePath;
      selection = null;
      past = [];
      future = [];
      seq = 0;
      baseId = 0;
      epoch += 1;
      savedCursor = cursor();
      commit();
    },
    apply(cmd: EditCommand): Result<void> {
      if (!project) return fail('VALIDATION_ERROR', 'no project is open');
      let next: ProjectV1;
      let patches: Patch[];
      let inverse: Patch[];
      try {
        [next, patches, inverse] = produceWithPatches(project, (draft) => cmd.run(draft));
      } catch (err) {
        return fail('INTERNAL', `command "${cmd.label}" failed`, { cause: err instanceof Error ? err.message : String(err) });
      }
      if (patches.length === 0) return ok(undefined);
      const violations = checkProjectConstraints(next);
      const first = violations[0];
      if (first) return fail('VALIDATION_ERROR', first.message, { label: cmd.label, violations });
      seq += 1;
      past.push({ id: seq, label: cmd.label, patches, inverse });
      if (past.length > HISTORY_LIMIT) baseId = past.shift()?.id ?? baseId;
      future = [];
      project = next;
      commit();
      return ok(undefined);
    },
    undo(): void {
      const entry = past.pop();
      if (!entry || !project) return;
      project = applyPatches(project, entry.inverse);
      future.push(entry);
      commit();
    },
    redo(): void {
      const entry = future.pop();
      if (!entry || !project) return;
      project = applyPatches(project, entry.patches);
      past.push(entry);
      commit();
    },
    /** The history position now. Read it BEFORE an async write and pass it to markSaved() afterwards. */
    getCursor: (): HistoryCursor => cursor(),
    /**
     * Records that the project at `at` (default: the current position) is in the file `filePath`. Edits made after `at`
     * stay unsaved; undoing back to `at` reads clean. If `at` fell off HISTORY_LIMIT it is unreachable: always dirty.
     * A cursor from a project that has since been replaced or closed is ignored.
     */
    markSaved(filePath: string, at: HistoryCursor = cursor()): void {
      if (at.epoch !== epoch || !project) return;
      path = filePath;
      savedCursor = at;
      commit();
    },
    /**
     * The open project is in no file at any history position (recovered from an autosave): dirty until the next
     * markSaved(), through undo and redo. Sets the saved position to one no cursor equals (history ids start at 1,
     * `baseId` at 0), so it adds no history entry.
     */
    markDirty(): void {
      if (!project) return;
      savedCursor = { epoch, id: -1 };
      commit();
    },
    select(s: Selection | null): void {
      selection = s;
      commit();
    },
    close(): void {
      project = null;
      path = null;
      selection = null;
      past = [];
      future = [];
      epoch += 1;
      savedCursor = cursor();
      commit();
    },
  };
}

export type ProjectStore = ReturnType<typeof createProjectStore>;
export const projectStore: ProjectStore = createProjectStore();

/** `sel` must return a stable value (a primitive or an existing object), not a freshly built one. */
export function useProjectStore<T>(sel: (s: ProjectState) => T): T {
  return useSyncExternalStore(projectStore.subscribe, () => sel(projectStore.getState()));
}
