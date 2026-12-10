// Decision logic of project-actions.ts with the IPC boundary (`api`) replaced; the project store and UI store are real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '../../../../src/shared/app-error';
import type { ChannelName, Result } from '../../../../src/shared/ipc-contract';
import { makeProject } from '../../../support/project-builder';

type Handler = (req: unknown) => Result<unknown> | Promise<Result<unknown>>;
const mocks = vi.hoisted(() => ({ calls: [] as { channel: string; req: unknown }[], handlers: new Map<string, Handler[]>() }));
vi.mock('../../../../src/renderer/api', () => ({
  api: {
    invoke: async (channel: string, req: unknown) => {
      mocks.calls.push({ channel, req });
      const queue = mocks.handlers.get(channel);
      const handler = queue && queue.length > 1 ? queue.shift() : queue?.[0];
      return handler ? handler(req) : { ok: true, data: {} };
    },
  },
}));

import { projectStore } from '../../../../src/renderer/state/project-store';
import { dismissToast, getToasts } from '../../../../src/renderer/features/notifications/notify-store';
import { projectUi } from '../../../../src/renderer/features/project/project-ui-store';
import {
  cancelNewProject, commitDiscard, createProject, guardUnsaved, openProjectFromDialog, openProjectPath, recoverProject, saveProject, saveProjectAs, startNewProject,
} from '../../../../src/renderer/features/project/project-actions';

const on = (channel: ChannelName, ...handlers: Handler[]): void => void mocks.handlers.set(channel, handlers);
const channels = (): string[] => mocks.calls.map((c) => c.channel);
const rename = (name: string) => projectStore.apply({ label: `rename ${name}`, run: (d) => void (d.name = name) });
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** An open, saved-then-edited (dirty) project with a file path. */
function openDirtyProject(path: string | null = '/work/a.beto.json') {
  const project = makeProject({ name: 'base' });
  projectStore.load(project, path);
  rename('edited');
  return project;
}
/** Answers the Lưu / Bỏ / Huỷ question once it is shown. */
const answerLater = (d: 'save' | 'discard' | 'cancel'): void => void tick().then(() => projectUi.get().decision?.(d));

beforeEach(() => {
  mocks.calls.length = 0;
  mocks.handlers.clear();
  projectStore.close();
  projectUi.set({ decision: null, pendingDiscardId: null, newDialogOpen: false, recovery: [] });
});
afterEach(() => {
  for (const toast of [...getToasts()]) dismissToast(toast.id); // the toast store is a module singleton
});
const toastCodes = (): string[] => getToasts().map((t) => t.code);

describe('saveProject', () => {
  it('test_projectActions_saveProject_denied_by_main_falls_back_to_save_as', async () => {
    // Arrange: a recovered project whose file main would not let us write
    openDirtyProject('/work/a.beto.json');
    on('project:save', () => fail('IO_PERMISSION_DENIED', 'no'), () => ok({ savedAt: 'now' }));
    on('dialog:saveProject', () => ok({ path: '/work/b.beto.json' }));
    // Act
    const saved = await saveProject();
    // Assert
    expect(saved).toBe(true);
    expect(channels()).toEqual(['project:save', 'dialog:saveProject', 'project:save']);
    expect(projectStore.getState()).toMatchObject({ path: '/work/b.beto.json', dirty: false });
    expect(toastCodes()).toEqual(['IO_PERMISSION_DENIED']); // the refusal is shown before Save As takes over
  });

  it('test_projectActions_saveProject_without_a_path_goes_straight_to_save_as', async () => {
    openDirtyProject(null);
    on('dialog:saveProject', () => ok({ path: '/work/new.beto.json' }));
    on('project:save', () => ok({ savedAt: 'now' }));
    expect(await saveProject()).toBe(true);
    expect(channels()).toEqual(['dialog:saveProject', 'project:save']);
  });

  it('test_projectActions_saveProject_other_failure_keeps_the_project_dirty_and_shows_an_error', async () => {
    openDirtyProject();
    on('project:save', () => fail('DISK_FULL', 'full'));
    expect(await saveProject()).toBe(false);
    expect(channels()).toEqual(['project:save']); // no Save As fallback for a full disk
    expect(projectStore.getState().dirty).toBe(true);
    expect(toastCodes()).toEqual(['DISK_FULL']); // T-089: a one-shot error is a toast (language-aware), not status bar text
  });

  it('test_projectActions_openProjectPath_parse_failure_raises_a_toast_with_the_error_code', async () => {
    // Arrange
    on('project:open', () => fail('PROJECT_PARSE_ERROR', 'bad json'));
    // Act
    const opened = await openProjectPath('/work/bad.beto.json');
    // Assert
    expect(opened).toBe(false);
    expect(toastCodes()).toEqual(['PROJECT_PARSE_ERROR']);
  });

  it('test_projectActions_save_with_no_edit_during_the_call_marks_the_project_clean', async () => {
    openDirtyProject();
    on('project:save', () => ok({ savedAt: 'now' }));
    await saveProject();
    expect(projectStore.getState().dirty).toBe(false);
  });
});

describe('one-shot project errors are toasts (T-089)', () => {
  it('test_projectActions_openProjectFromDialog_dialog_failure_raises_a_toast_and_opens_nothing', async () => {
    // Arrange
    on('dialog:openProject', () => fail('IO_PERMISSION_DENIED', 'no'));
    // Act
    await openProjectFromDialog();
    // Assert
    expect(toastCodes()).toEqual(['IO_PERMISSION_DENIED']);
    expect(channels()).toEqual(['dialog:openProject']);
  });

  it('test_projectActions_saveProjectAs_dialog_failure_raises_a_toast_and_writes_nothing', async () => {
    // Arrange
    openDirtyProject(null);
    on('dialog:saveProject', () => fail('INTERNAL', 'boom'));
    // Act
    const saved = await saveProjectAs();
    // Assert
    expect(saved).toBe(false);
    expect(toastCodes()).toEqual(['INTERNAL']);
    expect(channels()).toEqual(['dialog:saveProject']);
    expect(projectStore.getState().dirty).toBe(true);
  });

  it('test_projectActions_recoverProject_failure_raises_a_toast_and_keeps_the_open_project', async () => {
    // Arrange
    openDirtyProject(null);
    answerLater('discard');
    on('project:recover', () => fail('PROJECT_SCHEMA_INVALID', 'bad'));
    const item = { projectId: 'p-1', originalPath: '/work/r.beto.json', autosavePath: '/autosave/r.json', savedAt: 'now' };
    // Act
    const recovered = await recoverProject(item);
    // Assert
    expect(recovered).toBe(false);
    expect(toastCodes()).toEqual(['PROJECT_SCHEMA_INVALID']);
    expect(projectStore.getState().project?.name).toBe('edited');
  });
});

describe('guardUnsaved', () => {
  it('test_projectActions_guardUnsaved_no_project_or_clean_project_proceeds_without_asking', async () => {
    expect(await guardUnsaved()).toBe(true);
    projectStore.load(makeProject(), '/a.beto.json');
    expect(await guardUnsaved()).toBe(true);
    expect(projectUi.get().decision).toBeNull();
    expect(mocks.calls).toEqual([]);
  });

  it('test_projectActions_guardUnsaved_cancel_stops_and_touches_nothing', async () => {
    openDirtyProject();
    answerLater('cancel');
    expect(await guardUnsaved()).toBe(false);
    expect(mocks.calls).toEqual([]);
    expect(projectUi.get().pendingDiscardId).toBeNull();
  });

  it('test_projectActions_guardUnsaved_save_saves_then_proceeds', async () => {
    openDirtyProject();
    on('project:save', () => ok({ savedAt: 'now' }));
    answerLater('save');
    expect(await guardUnsaved()).toBe(true);
    expect(channels()).toEqual(['project:save']);
  });

  it('test_projectActions_guardUnsaved_save_that_fails_does_not_proceed', async () => {
    openDirtyProject();
    on('project:save', () => fail('DISK_FULL', 'full'));
    answerLater('save');
    expect(await guardUnsaved()).toBe(false);
  });

  it('test_projectActions_guardUnsaved_discard_proceeds_but_defers_the_autosave_delete_M3', async () => {
    const project = openDirtyProject();
    answerLater('discard');
    expect(await guardUnsaved()).toBe(true);
    expect(channels()).toEqual([]); // nothing deleted yet
    expect(projectUi.get().pendingDiscardId).toBe(project.id);
    await commitDiscard();
    expect(mocks.calls).toEqual([{ channel: 'project:discardRecovery', req: { projectId: project.id } }]);
    expect(projectUi.get().pendingDiscardId).toBeNull();
  });
});

describe('M3 discard happens only after the replacing action succeeded', () => {
  it('test_projectActions_discard_then_new_project_dialog_cancelled_keeps_the_autosave_M3', async () => {
    openDirtyProject();
    answerLater('discard');
    await startNewProject();
    expect(projectUi.get().newDialogOpen).toBe(true);
    cancelNewProject();
    await tick();
    expect(channels()).toEqual([]);
    expect(projectUi.get().pendingDiscardId).toBeNull();
    expect(projectStore.getState().project?.name).toBe('edited'); // the old project is still open
  });

  it('test_projectActions_discard_then_new_project_created_deletes_the_old_autosave_M3', async () => {
    const old = openDirtyProject();
    answerLater('discard');
    await startNewProject();
    await createProject({ name: 'Mới', aspect: '16:9', fps: 30 });
    expect(mocks.calls).toEqual([{ channel: 'project:discardRecovery', req: { projectId: old.id } }]);
    expect(projectStore.getState().project?.name).toBe('Mới');
  });

  it('test_projectActions_discard_then_failed_open_keeps_the_autosave_M3', async () => {
    openDirtyProject();
    on('project:open', () => fail('PROJECT_PARSE_ERROR', 'bad'));
    on('recent:list', () => ok([]));
    answerLater('discard');
    expect(await openProjectPath('/work/bad.beto.json')).toBe(false);
    expect(channels()).not.toContain('project:discardRecovery');
    expect(projectUi.get().pendingDiscardId).toBeNull();
  });

  it('test_projectActions_discard_then_successful_open_deletes_the_old_autosave_M3', async () => {
    const old = openDirtyProject();
    on('project:open', () => ok({ project: makeProject({ name: 'opened' }), missingAssetIds: [] }));
    answerLater('discard');
    expect(await openProjectPath('/work/b.beto.json')).toBe(true);
    expect(mocks.calls.filter((c) => c.channel === 'project:discardRecovery')).toEqual([{ channel: 'project:discardRecovery', req: { projectId: old.id } }]);
  });

  it('test_projectActions_discard_then_recover_failure_keeps_the_autosave_M3', async () => {
    openDirtyProject();
    on('project:recover', () => fail('PROJECT_PARSE_ERROR', 'bad'));
    answerLater('discard');
    expect(await recoverProject({ projectId: makeProject().id, originalPath: null, autosavePath: '/x', savedAt: 'now' })).toBe(false);
    expect(channels()).toEqual(['project:recover']);
  });
});
