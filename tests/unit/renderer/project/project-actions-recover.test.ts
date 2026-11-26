// P03 R7 / T-024 fix round 1: a recovered project is unsaved at every history position, with no synthetic history entry.
// Same harness as project-actions-save-race.test.ts: the IPC boundary (`api`) is replaced, the project store is real.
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
import { recoverProject, saveProject } from '../../../../src/renderer/features/project/project-actions';

const on = (channel: ChannelName, handler: Handler): void => void mocks.handlers.set(channel, handler);
const rename = (name: string) => projectStore.apply({ label: `rename ${name}`, run: (d) => void (d.name = name) });
const ORIGINAL = '/work/a.beto.json';

async function recover(): Promise<void> {
  const project = makeProject({ name: 'recovered' });
  on('project:recover', () => ok({ project, missingAssetIds: [] }));
  on('project:save', () => ok({ savedAt: 'now' }));
  const item = { projectId: project.id, originalPath: ORIGINAL, autosavePath: '/autosave/x.json', savedAt: 'now' };
  expect(await recoverProject(item)).toBe(true);
}

beforeEach(() => {
  mocks.handlers.clear();
  projectStore.close();
});

describe('recoverProject dirty state', () => {
  it('test_projectActions_recover_opens_dirty_with_nothing_to_undo', async () => {
    await recover();
    expect(projectStore.getState()).toMatchObject({ dirty: true, canUndo: false, path: ORIGINAL });
    expect(projectStore.getState().project?.name).toBe('recovered');
  });

  it('test_projectActions_recover_then_undo_still_reads_dirty_R7', async () => {
    // Arrange: the recovered content was never written to the file
    await recover();
    // Act: one Ctrl+Z (a no-op when there is no history, or the user's own edit)
    projectStore.undo();
    rename('typed after recover');
    projectStore.undo();
    // Assert
    expect(projectStore.getState().dirty).toBe(true);
    expect(projectStore.getState().project?.name).toBe('recovered');
  });

  it('test_projectActions_recover_then_save_reads_clean_and_stays_clean_until_an_edit', async () => {
    await recover();
    expect(await saveProject()).toBe(true);
    expect(projectStore.getState().dirty).toBe(false);
    rename('after save');
    expect(projectStore.getState().dirty).toBe(true);
  });
});
