// P03 M1 / T-024: edits made while main is writing the file are not in the file, so the project must stay dirty.
// Same harness as project-actions.test.ts: the IPC boundary (`api`) is replaced, the project store and UI store are real.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ok } from '../../../../src/shared/app-error';
import type { ChannelName, Result } from '../../../../src/shared/ipc-contract';
import { makeProject } from '../../../support/project-builder';

type Handler = (req: unknown) => Result<unknown> | Promise<Result<unknown>>;
const mocks = vi.hoisted(() => ({ handlers: new Map<string, Handler>() }));
vi.mock('../../../../src/renderer/api', () => ({
  api: {
    invoke: async (channel: string, req: unknown) => {
      const handler = mocks.handlers.get(channel);
      return handler ? handler(req) : { ok: true, data: {} };
    },
  },
}));

import { projectStore } from '../../../../src/renderer/state/project-store';
import { saveProject } from '../../../../src/renderer/features/project/project-actions';

const on = (channel: ChannelName, handler: Handler): void => void mocks.handlers.set(channel, handler);
const rename = (name: string) => projectStore.apply({ label: `rename ${name}`, run: (d) => void (d.name = name) });

/** An open project with one edit ('edited') that is not saved yet. */
function openDirtyProject(path: string | null = '/work/a.beto.json'): void {
  projectStore.load(makeProject({ name: 'base' }), path);
  rename('edited');
}

beforeEach(() => {
  mocks.handlers.clear();
  projectStore.close();
});

describe('saveProject with edits during the write', () => {
  it('test_projectActions_edit_made_while_a_save_is_in_flight_stays_dirty_M1', async () => {
    // Arrange: the user types again before main answers
    openDirtyProject();
    on('project:save', () => {
      rename('typed during the save');
      return ok({ savedAt: 'now' });
    });
    // Act
    expect(await saveProject()).toBe(true);
    // Assert: the file holds 'edited' only, so the project still counts as unsaved
    expect(projectStore.getState()).toMatchObject({ dirty: true, path: '/work/a.beto.json' });
    expect(projectStore.getState().project?.name).toBe('typed during the save');
  });

  it('test_projectActions_edit_during_save_then_undo_once_equals_the_file_and_reads_clean_without_marker_entry', async () => {
    // Arrange
    openDirtyProject();
    on('project:save', () => {
      rename('typed during the save');
      return ok({ savedAt: 'now' });
    });
    await saveProject();
    // Act
    projectStore.undo();
    // Assert: the undone entry is the user's edit (not a synthetic marker); the project is what the file holds
    expect(projectStore.getState().project?.name).toBe('edited');
    expect(projectStore.getState().dirty).toBe(false);
    projectStore.redo();
    expect(projectStore.getState().dirty).toBe(true);
  });

  it('test_projectActions_two_edits_during_save_then_undo_once_still_reads_dirty', async () => {
    // Arrange: the reviewer's R1 case; one undo leaves an edit that the file lacks
    openDirtyProject();
    on('project:save', () => {
      rename('typed 1');
      rename('typed 2');
      return ok({ savedAt: 'now' });
    });
    await saveProject();
    // Act
    projectStore.undo();
    // Assert
    expect(projectStore.getState().dirty).toBe(true);
    expect(projectStore.getState().project?.name).toBe('typed 1');
  });

  it('test_projectActions_edit_while_the_save_as_dialog_is_open_stays_dirty', async () => {
    // Arrange: Save As captures the project, then the user edits while the file dialog is open
    openDirtyProject(null);
    on('dialog:saveProject', () => {
      rename('typed in the dialog');
      return ok({ path: '/work/new.beto.json' });
    });
    on('project:save', () => ok({ savedAt: 'now' }));
    // Act
    expect(await saveProject()).toBe(true);
    // Assert: the file got the project as it was before the dialog
    expect(projectStore.getState()).toMatchObject({ dirty: true, path: '/work/new.beto.json' });
  });
});
