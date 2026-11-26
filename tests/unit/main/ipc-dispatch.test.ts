import { describe, expect, it, vi } from 'vitest';
import { ok } from '@shared/app-error';
import { makeProject } from '../../support/project-builder';
import { dispatchRequest } from '../../../src/main/ipc/ipc-dispatch';

describe('ipcDispatch', () => {
  it('test_ipcDispatch_invalid_payload_returns_VALIDATION_ERROR_and_never_calls_handler', async () => {
    // Arrange
    const handler = vi.fn(async () => ok({ paths: [] as string[], skipped: [] as string[] }));
    // Act: relative path violates the absolute-path rule
    const result = await dispatchRequest('dialog:registerDropped', { paths: ['relative.mp4'] }, handler);
    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('VALIDATION_ERROR');
      expect(result.error.retryable).toBe(false);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it('test_ipcDispatch_missing_required_field_returns_VALIDATION_ERROR', async () => {
    const result = await dispatchRequest('project:open', {}, async () => ok({ project: null as never, missingAssetIds: [] }));
    expect(result.ok === false && result.error.code).toBe('VALIDATION_ERROR');
  });

  it('test_ipcDispatch_extra_property_returns_VALIDATION_ERROR', async () => {
    const result = await dispatchRequest('job:list', { sneaky: 1 }, async () => ok({ jobs: [] }));
    expect(result.ok === false && result.error.code).toBe('VALIDATION_ERROR');
  });

  it('test_ipcDispatch_valid_payload_returns_handler_result', async () => {
    const handler = vi.fn(async (req: { paths: string[] }) => ok({ paths: req.paths, skipped: [] as string[] }));
    const result = await dispatchRequest('dialog:registerDropped', { paths: ['/a/b.mp4'] }, handler);
    expect(result).toEqual({ ok: true, data: { paths: ['/a/b.mp4'], skipped: [] } });
    expect(handler).toHaveBeenCalledWith({ paths: ['/a/b.mp4'] });
  });

  it('test_ipcDispatch_handler_throwing_returns_INTERNAL_without_leaking_message', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true); // the failure is logged to stderr before init
    const result = await dispatchRequest('job:list', {}, async () => {
      throw new Error('secret /Users/an/path leaked');
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INTERNAL');
      expect(JSON.stringify(result.error)).not.toContain('secret');
    }
    stderr.mockRestore();
  });

  it('test_ipcDispatch_export_start_rasters_must_be_binary', async () => {
    // Arrange: everything valid except the raster payload type, so only the instanceof rule can reject it
    const base = { project: makeProject(), presetId: '1080p', quality: 1, burnSubtitles: true, outputPath: '/tmp/out.mp4', overwrite: false };
    const raster = (png: unknown) => ({ rasters: [{ refId: '00000000-0000-4000-8000-000000000001', png, width: 4, height: 4 }] });
    const handler = vi.fn(async () => ok({ jobId: 'job' }));
    // Act
    const good = await dispatchRequest('export:start', { ...base, ...raster(new Uint8Array([1, 2, 3])) } as never, handler);
    const bad = await dispatchRequest('export:start', { ...base, ...raster([1, 2, 3]) } as never, handler);
    // Assert
    expect(good).toEqual({ ok: true, data: { jobId: 'job' } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(bad.error.details)).toContain('/rasters/0/png');
    }
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
