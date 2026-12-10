// Export flow guards (T-046 fix round 1): the run belongs to the project it started from (review L-2), and a failure before main
// answers is shown instead of lost (review L-1). Same fake window.api + real project store as export-ui-flow.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import { makeProject } from '../../support/project-builder';
import { addTrackCommand } from '../../../src/renderer/features/timeline/commands/timeline-commands';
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

  it.each([
    ['test_exportFlow_raster_step_throwing_a_code_keeps_that_code_as_reason', 'RASTER_NO_2D_CONTEXT', 'RASTER_NO_2D_CONTEXT'],
    ['test_exportFlow_raster_step_throwing_free_text_gets_a_generic_reason', '/Users/secret font failed', 'raster-failed'],
    ['test_exportFlow_raster_message_with_a_path_before_a_code_token_gets_a_generic_reason', 'draw /Users/secret/a.ttf RASTER_ABC', 'raster-failed'],
  ] as const)('%s', async (_title, message, reason) => {
    // Arrange
    const { flow, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4') }, { collectRasters: async () => Promise.reject(new Error(message)) });
    flow.open();
    // Act
    await flow.start();
    // Assert: a short code in `reason`, never the message text
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'INTERNAL', reason });
    expect(JSON.stringify(ui.get())).not.toContain('/Users/secret');
  });

  it('test_exportFlow_start_failure_logs_the_reason_code_only', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { flow } = setup({ 'dialog:saveExport': saved('/out/a.mp4') }, { collectRasters: async () => Promise.reject(new Error('/Users/secret/font.ttf broke')) });
    flow.open();
    // Act
    await flow.start();
    // Assert: one line with the code and nothing of the message
    expect(warn.mock.calls).toEqual([['[export] start failed: INTERNAL raster-failed']]);
  });

  it('test_exportFlow_invoke_throwing_gets_the_bridge_reason', async () => {
    // Arrange
    const { flow, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': () => { throw new Error('RASTER_LOOKALIKE /Users/secret'); } });
    flow.open();
    // Act
    await flow.start();
    // Assert
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'INTERNAL', reason: 'start-failed' });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('exportFlow overwrite reuses the drawn rasters', () => {
  const existsThenRuns = () => {
    let n = 0;
    return { 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': () => (++n === 1 ? fail('EXPORT_OUTPUT_EXISTS', 'x', { reason: 'exists' }) : ok({ jobId: 'job-1' })) };
  };

  it('test_exportFlow_confirmed_overwrite_does_not_collect_rasters_again', async () => {
    // Arrange
    let collected = 0;
    const { flow, ui, calls } = setup(existsThenRuns(), { collectRasters: async () => { collected++; return []; } });
    flow.open();
    await flow.start();
    // Act
    await flow.confirmOverwrite();
    // Assert: one raster pass, two starts, the second with overwrite
    expect(collected).toBe(1);
    expect(calls.filter((c) => c.channel === 'export:start').map((c) => c.req['overwrite'])).toEqual([false, true]);
    expect(ui.get().run).toMatchObject({ phase: 'running', jobId: 'job-1' });
  });

  it('test_exportFlow_overwrite_after_the_project_changed_collects_rasters_again', async () => {
    // Arrange: the user edits the project while the "replace it?" prompt is open
    let collected = 0;
    const { flow, store } = setup(existsThenRuns(), { collectRasters: async () => { collected++; return []; } });
    flow.open();
    await flow.start();
    store.apply(addTrackCommand('text'));
    // Act
    await flow.confirmOverwrite();
    // Assert
    expect(collected).toBe(2);
  });

  it.each([
    ['test_exportFlow_overwrite_after_burn_in_changed_collects_rasters_again', { burnSubtitles: false }],
    ['test_exportFlow_overwrite_after_preset_changed_collects_rasters_again', { presetId: '720p' as const }],
  ])('%s', async (_title, change) => {
    // Arrange: a dialog choice changes behind the "replace it?" prompt (the pictures depend on both)
    let collected = 0;
    const { flow, ui } = setup(existsThenRuns(), { collectRasters: async () => { collected++; return []; } });
    flow.open();
    await flow.start();
    ui.set({ settings: { ...ui.get().settings, ...change } });
    // Act
    await flow.confirmOverwrite();
    // Assert
    expect(collected).toBe(2);
  });
});
