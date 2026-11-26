// What the export dialog's buttons do, with a fake window.api and the REAL project store: the project changes only when a job finishes.
import { describe, expect, it } from 'vitest';
import { fail, ok } from '@shared/app-error';
import { base, done, saved, setup } from './export-flow-harness';
import type { Reply } from './export-flow-harness';

describe('exportFlow', () => {
  it('test_exportFlow_start_sends_choices_and_path_then_job_done_sets_last_export_in_one_undo_step', async () => {
    // Arrange
    const { flow, store, ui, calls } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    ui.set({ settings: { presetId: '720p', quality: 2, burnSubtitles: false } });
    // Act
    await flow.start();
    flow.onEvent({ name: 'job:progress', payload: { ...base, ratio: 0.5, outTimeUs: 1 } });
    const midway = store.getState().project?.lastExport;
    flow.onEvent(done);
    // Assert
    expect(calls.map((c) => c.channel)).toEqual(['dialog:saveExport', 'export:start']);
    expect(calls[1]?.req).toMatchObject({ presetId: '720p', quality: 2, burnSubtitles: false, outputPath: '/out/a.mp4', overwrite: false, rasters: [] });
    expect(midway).toBeNull();
    expect(ui.get().run).toMatchObject({ phase: 'done', ratio: 1 });
    expect(store.getState().project?.lastExport).toEqual({ presetId: '720p', quality: 2, burnSubtitles: false });
    store.undo();
    expect(store.getState().project?.lastExport).toBeNull();
  });

  it('test_exportFlow_save_dialog_cancelled_starts_nothing', async () => {
    // Arrange
    const { flow, ui, calls } = setup({ 'dialog:saveExport': saved(null) });
    flow.open();
    // Act
    await flow.start();
    // Assert
    expect(calls.map((c) => c.channel)).toEqual(['dialog:saveExport']);
    expect(ui.get().run.phase).toBe('idle');
  });

  it('test_exportFlow_existing_file_asks_then_confirm_restarts_with_overwrite_without_second_save_dialog', async () => {
    // Arrange: main answers "exists" to the first start only
    let n = 0;
    const { flow, ui, calls } = setup({
      'dialog:saveExport': saved('/out/a.mp4'),
      'export:start': () => (++n === 1 ? fail('EXPORT_OUTPUT_EXISTS', 'exists', { reason: 'exists' }) : ok({ jobId: 'job-1' })),
    });
    flow.open();
    // Act
    await flow.start();
    const asked = ui.get().confirmOverwrite;
    await flow.confirmOverwrite();
    // Assert
    expect(asked).toBe('/out/a.mp4');
    expect(calls.map((c) => c.channel)).toEqual(['dialog:saveExport', 'export:start', 'export:start']);
    expect(calls[2]?.req).toMatchObject({ outputPath: '/out/a.mp4', overwrite: true });
    expect(ui.get()).toMatchObject({ confirmOverwrite: null, run: { phase: 'running', jobId: 'job-1' } });
  });

  it('test_exportFlow_declining_overwrite_keeps_the_old_file_and_the_project', async () => {
    // Arrange
    const { flow, store, ui, calls } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': fail('EXPORT_OUTPUT_EXISTS', 'x', { reason: 'exists' }) });
    flow.open();
    await flow.start();
    // Act
    flow.declineOverwrite();
    // Assert
    expect(ui.get().confirmOverwrite).toBeNull();
    expect(calls.filter((c) => c.channel === 'export:start')).toHaveLength(1);
    expect(store.getState().project?.lastExport).toBeNull();
  });

  it('test_exportFlow_output_is_an_input_shows_error_code_not_a_prompt', async () => {
    // Arrange
    const { flow, ui } = setup({ 'dialog:saveExport': saved('/media/a.mp4'), 'export:start': fail('EXPORT_OUTPUT_EXISTS', 'x', { reason: 'is-input' }) });
    flow.open();
    // Act
    await flow.start();
    // Assert
    expect(ui.get().confirmOverwrite).toBeNull();
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'EXPORT_OUTPUT_EXISTS', reason: 'is-input' });
  });

  it('test_exportFlow_job_failed_leaves_project_unchanged_and_allows_a_new_start', async () => {
    // Arrange
    const { flow, store, calls } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.start();
    const history = store.getState();
    // Act
    flow.onEvent({ name: 'job:failed', payload: { ...base, error: { code: 'FFMPEG_CRASHED', message: 'boom', retryable: true } } });
    await flow.start();
    // Assert
    expect(history.project?.lastExport).toBeNull();
    expect(store.getState().project?.lastExport).toBeNull();
    expect(calls.filter((c) => c.channel === 'export:start')).toHaveLength(2);
  });

  it('test_exportFlow_event_before_start_answered_is_replayed_for_its_job', async () => {
    // Arrange: the process fails so fast that job:failed arrives before export:start resolved
    const replies: Record<string, Reply> = { 'dialog:saveExport': saved('/out/a.mp4') };
    const { flow, ui } = setup(replies);
    replies['export:start'] = () => {
      flow.onEvent({ name: 'job:failed', payload: { ...base, error: { code: 'FFMPEG_EXIT_NONZERO', message: 'x', retryable: true } } });
      return ok({ jobId: 'job-1' });
    };
    flow.open();
    // Act
    await flow.start();
    // Assert
    expect(ui.get().run).toMatchObject({ phase: 'failed', error: 'FFMPEG_EXIT_NONZERO' });
  });

  it('test_exportFlow_cancel_invokes_job_cancel_for_the_running_job_only', async () => {
    // Arrange
    const { flow, calls } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.cancel();
    expect(calls).toHaveLength(0);
    await flow.start();
    // Act
    await flow.cancel();
    // Assert
    expect(calls.at(-1)).toEqual({ channel: 'job:cancel', req: { jobId: 'job-1' } });
  });

  it('test_exportFlow_second_start_while_running_is_ignored', async () => {
    // Arrange
    const { flow, calls } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.start();
    // Act
    await flow.start();
    // Assert
    expect(calls.filter((c) => c.channel === 'export:start')).toHaveLength(1);
  });

  it('test_exportFlow_cancelled_job_shows_cancelled_and_does_not_touch_the_project', async () => {
    // Arrange
    const { flow, store, ui } = setup({ 'dialog:saveExport': saved('/out/a.mp4'), 'export:start': ok({ jobId: 'job-1' }) });
    flow.open();
    await flow.start();
    // Act
    flow.onEvent({ name: 'job:failed', payload: { ...base, error: { code: 'JOB_CANCELLED', message: 'x', retryable: false } } });
    // Assert
    expect(ui.get().run.phase).toBe('cancelled');
    expect(store.getState().project?.lastExport).toBeNull();
  });
});
