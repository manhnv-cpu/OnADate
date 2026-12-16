// Pure rules of the export dialog (renderer): presets per aspect, starting choices, how job events move a run, and the messages.
// Lives in the integration folder, like relink-flow.test.ts, because this phase owns no unit-test folder for the renderer.
import { describe, expect, it } from 'vitest';
import { exportErrorKey, formatEta, IDLE_RUN, initialSettings, presetsForAspect, reduceExportRun, suggestedFileName } from '../../../src/renderer/features/export/export-model';
import type { ExportRun } from '../../../src/renderer/features/export/export-model';
import { makeProject } from '../../support/project-builder';

const running = (o: Partial<ExportRun> = {}): ExportRun => ({ ...IDLE_RUN, phase: 'running', jobId: 'job-1', ...o });
const base = { jobId: 'job-1', kind: 'export' as const };

describe('export dialog model', () => {
  it('test_exportUi_presets_for_16x9_exclude_vertical_and_for_9x16_only_vertical', () => {
    expect(presetsForAspect('16:9')).toEqual(['1080p', '720p']);
    expect(presetsForAspect('9:16')).toEqual(['vertical1080']);
  });

  it('test_exportUi_presets_for_4x3_1x1_4x5_only_those_of_the_project_aspect', () => {
    // Arrange + Act + Assert: 1080 first (the default choice), no 720p for 1:1 and 4:5
    expect(presetsForAspect('4:3')).toEqual(['1080p-4x3', '720p-4x3']);
    expect(presetsForAspect('1:1')).toEqual(['1080p-1x1']);
    expect(presetsForAspect('4:5')).toEqual(['1080p-4x5']);
    expect(initialSettings(makeProject({ settings: { aspect: '4:3', width: 1440, height: 1080, fps: 30, sampleRate: 48000 } }))).toEqual({ presetId: '1080p-4x3', quality: 1, burnSubtitles: true });
  });

  it('test_exportUi_initial_settings_reuse_last_export_when_it_fits_else_first_allowed_preset', () => {
    // Arrange
    const fits = makeProject({ lastExport: { presetId: '720p', quality: 2, burnSubtitles: false } });
    const wrongAspect = makeProject({ lastExport: { presetId: 'vertical1080', quality: 0, burnSubtitles: false } });
    // Act + Assert
    expect(initialSettings(fits)).toEqual({ presetId: '720p', quality: 2, burnSubtitles: false });
    expect(initialSettings(wrongAspect)).toEqual({ presetId: '1080p', quality: 1, burnSubtitles: true });
    expect(initialSettings(makeProject())).toEqual({ presetId: '1080p', quality: 1, burnSubtitles: true });
  });

  it('test_exportUi_progress_only_for_own_job_and_never_goes_backwards', () => {
    // Arrange
    const run = running({ ratio: 0.4 });
    // Act
    const other = reduceExportRun(run, { name: 'job:progress', payload: { ...base, jobId: 'other', ratio: 0.9, outTimeUs: 1 } });
    const back = reduceExportRun(run, { name: 'job:progress', payload: { ...base, ratio: 0.2, outTimeUs: 1 } });
    const ahead = reduceExportRun(run, { name: 'job:progress', payload: { ...base, ratio: 0.6, outTimeUs: 1, etaSec: 42 } });
    // Assert
    expect(other).toBe(run);
    expect(back.ratio).toBe(0.4);
    expect(ahead).toMatchObject({ ratio: 0.6, etaSec: 42 });
  });

  it('test_exportUi_done_failed_cancelled_end_the_run_and_late_events_are_ignored', () => {
    // Arrange
    const done = reduceExportRun(running(), { name: 'job:done', payload: { ...base, result: { outputPath: '/out/a.mp4' } } });
    const failed = reduceExportRun(running(), { name: 'job:failed', payload: { ...base, error: { code: 'FFMPEG_CRASHED', message: 'x', retryable: true } } });
    const cancelled = reduceExportRun(running(), { name: 'job:failed', payload: { ...base, error: { code: 'JOB_CANCELLED', message: 'x', retryable: false } } });
    // Act + Assert
    expect(done).toMatchObject({ phase: 'done', ratio: 1, outputPath: '/out/a.mp4' });
    expect(failed).toMatchObject({ phase: 'failed', error: 'FFMPEG_CRASHED' });
    expect(cancelled).toMatchObject({ phase: 'cancelled', error: 'JOB_CANCELLED' });
    expect(reduceExportRun(done, { name: 'job:failed', payload: { ...base, error: { code: 'INTERNAL', message: 'x', retryable: false } } })).toBe(done);
  });

  it('test_exportUi_error_messages_by_code_never_carry_main_text', () => {
    // Arrange: main's message may hold a path or ffmpeg text; the UI maps the code (and a short reason) to its own locale key
    // Act + Assert
    expect(exportErrorKey('FFMPEG_CRASHED', null)).toBe('export.error.FFMPEG_CRASHED');
    expect(exportErrorKey('EXPORT_OUTPUT_EXISTS', 'is-input')).toBe('export.error.EXPORT_OUTPUT_EXISTS.is-input');
    expect(exportErrorKey('MEDIA_NOT_FOUND', 'not-granted')).toBe('export.error.MEDIA_NOT_FOUND.not-granted');
    expect(exportErrorKey('UPDATE_NETWORK_ERROR', null)).toBe('export.error.generic');
  });

  it('test_exportUi_refused_text_picture_shows_the_text_feature_message', () => {
    // Arrange: main refuses export:start with VALIDATION_ERROR + a `raster-*` reason (export-raster-check.ts); owner decision D1
    // Act + Assert: the readable text-picture message, not the generic validation one; other reasons and codes are unchanged
    expect(exportErrorKey('VALIDATION_ERROR', 'raster-too-large')).toBe('text.raster.refused.tooLarge');
    expect(exportErrorKey('VALIDATION_ERROR', 'raster-not-png')).toBe('text.raster.refused.invalid');
    expect(exportErrorKey('VALIDATION_ERROR', 'raster-missing')).toBe('text.raster.refused.mismatch');
    expect(exportErrorKey('VALIDATION_ERROR', 'too-many-inputs')).toBe('export.error.VALIDATION_ERROR');
    expect(exportErrorKey('VALIDATION_ERROR', null)).toBe('export.error.VALIDATION_ERROR');
    expect(exportErrorKey('INTERNAL', 'raster-too-large')).toBe('export.error.INTERNAL');
  });

  it('test_exportUi_eta_and_suggested_name_formats', () => {
    expect(formatEta(65)).toBe('1:05');
    expect(formatEta(3723)).toBe('1:02:03');
    expect(formatEta(null)).toBeNull();
    expect(formatEta(-1)).toBeNull();
    expect(suggestedFileName(makeProject({ name: 'a/b:c' }))).toBe('a b c');
    expect(suggestedFileName(makeProject({ name: '  ' }))).toBe('export');
  });
});
