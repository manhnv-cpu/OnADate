// Export flow guards (T-046 fix round 1): the run belongs to the project it started from (review L-2), and a failure before main
// answers is shown instead of lost (review L-1). Same fake window.api + real project store as export-ui-flow.test.ts.
import { describe, expect, it } from 'vitest';
import { fail, ok } from '@shared/app-error';
import { makeProject } from '../../support/project-builder';
import { done, saved, setup } from './export-flow-harness';
import type { Reply } from './export-flow-harness';

describe('exportFlow run binding', () => {
  it('test_exportFlow_job_done_after_another_project_was_opened_leaves_that_project_untouched', async () => {
    // Arrange: export started on project A; the user opens project B while it runs
    const { flow, store, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.start();
    store.load(makeProject({ name: 'project B' }), '/work/b.beto.json');
    // Act
    flow.onEvent(done);
    // Assert: the run is finished, but B has no lastExport and no extra undo step
    expect(ui.get().run.phase).toBe('done');
    expect(store.getState().project?.lastExport).toBeNull();
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_exportFlow_job_done_on_the_same_project_still_sets_last_export', async () => {
    // Arrange
    const { flow, store } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.start();
    // Act
    flow.onEvent(done);
    // Assert
    expect(store.getState().project?.lastExport).toEqual({ presetId: '1080p', quality: 1, burnSubtitles: true });
  });
});

describe('exportFlow failure before main answers', () => {
  it.each([
    ['test_exportFlow_start_where_collectRasters_throws_shows_a_failed_state', 'collectRasters'],
    ['test_exportFlow_start_where_the_invoke_throws_shows_a_failed_state', 'invoke'],
  ] as const)('%s', async (_title, where) => {
    // Arrange: the renderer-side step rejects (the IPC bridge going away, a canvas that cannot be drawn)
    const boom = async (): Promise<never> => Promise.reject(new Error('/Users/secret boom'));
    const over = where === 'collectRasters' ? { collectRasters: boom } : {};
    const replies: Record<string, Reply> = { 'dialog:saveExport': saved('/out/a.mp4') };
    if (where === 'invoke') replies['export:start'] = () => { throw new Error('/Users/secret boom'); };
    const { flow, ui } = setup(replies, over);
    flow.open();
    // Act
    await flow.start();
    // Assert: an error state with a code, no stuck "starting", and nothing of the message
    expect(ui.get().starting).toBe(false);
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'INTERNAL' });
    expect(JSON.stringify(ui.get())).not.toContain('/Users/secret');
  });

  it('test_exportFlow_a_failed_start_can_be_retried', async () => {
    // Arrange: first start throws, second answers
    let n = 0;
    const { flow, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': () => { if (++n === 1) throw new Error('x'); return ok({ jobId: 'job-1' }); } });
    flow.open();
    await flow.start();
    // Act
    await flow.start();
    // Assert
    expect(ui.get().run).toMatchObject({ phase: 'running', jobId: 'job-1' });
  });

  it('test_exportFlow_main_refusal_still_shows_its_own_code', async () => {
    // Arrange
    const { flow, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': fail('VALIDATION_ERROR', 'x', { reason: 'too-many-inputs' }) });
    flow.open();
    // Act
    await flow.start();
    // Assert
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'VALIDATION_ERROR', reason: 'too-many-inputs' });
  });
});
