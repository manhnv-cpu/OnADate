// export:start without FFmpeg: validation, grants, refusals. (Real ffmpeg: tests/integration/export; temp files: export-service-temp-files.test.ts.)
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fail } from '@shared/app-error';
import { makeAsset, makeClip, makeTrack } from '../../../support/project-builder';
import { blocker, ctx, errorOf, request, S, service, stubRunner, tmpEntries, useServiceDirs } from './export-service-harness';

useServiceDirs();

describe('exportService.start', () => {
  it('test_exportService_preset_not_matching_aspect_returns_VALIDATION_ERROR_and_leaves_no_temp_dir', async () => {
    // Arrange
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request({ presetId: 'vertical1080' }));
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'preset-aspect' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
  });

  it('test_exportService_output_without_write_grant_returns_VALIDATION_ERROR', async () => {
    // Arrange: a path nobody granted for writing
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request({ outputPath: join(ctx.dir, 'never-granted.mp4') }));
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'not-granted' } });
    expect(specs).toHaveLength(0);
  });

  it('test_exportService_asset_file_missing_returns_MEDIA_NOT_FOUND', async () => {
    // Arrange: granted, but the file is gone
    rmSync(ctx.media);
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request());
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'MEDIA_NOT_FOUND' });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
  });

  it('test_exportService_asset_without_read_grant_returns_MEDIA_NOT_FOUND', async () => {
    // Arrange: the project names a clip on a file the session never granted
    const stranger = join(ctx.dir, 'stranger.mp4');
    writeFileSync(stranger, 'x');
    const asset = makeAsset({ originalPath: stranger });
    const v = makeTrack('video');
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request({}, { assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id })] }));
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'MEDIA_NOT_FOUND', details: { reason: 'not-granted' } });
    expect(specs).toHaveLength(0);
  });

  it('test_exportService_existing_output_without_overwrite_returns_EXPORT_OUTPUT_EXISTS', async () => {
    // Arrange
    const req = request();
    writeFileSync(req.outputPath, 'old');
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(req);
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'exists' } });
    expect(specs).toHaveLength(0);
    expect(readFileSync(req.outputPath, 'utf8')).toBe('old');
  });

  it('test_exportService_existing_output_with_overwrite_is_accepted_and_job_enqueued', async () => {
    // Arrange
    const req = request({ overwrite: true });
    writeFileSync(req.outputPath, 'old');
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(req);
    // Assert
    expect(r).toEqual({ ok: true, data: { jobId: 'job-1' } });
    expect(specs).toHaveLength(1);
    expect(readFileSync(req.outputPath, 'utf8')).toBe('old'); // untouched until the job succeeds
  });

  it('test_exportService_second_start_while_an_export_runs_returns_JOB_RUNNING', async () => {
    // Arrange
    const { runner, specs } = stubRunner({ list: () => [{ jobId: 'job-0', kind: 'export', ratio: 0.2 }] });
    // Act
    const r = await service(runner).start(request());
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'JOB_RUNNING' });
    expect(specs).toHaveLength(0);
  });

  it('test_exportService_ffmpeg_missing_returns_FFMPEG_NOT_FOUND', async () => {
    // Arrange
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner, blocker(), { resolvePaths: () => fail('FFMPEG_NOT_FOUND', 'missing') }).start(request());
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'FFMPEG_NOT_FOUND' });
    expect(specs).toHaveLength(0);
  });

  it('test_exportService_compile_error_returns_it_and_leaves_no_temp_dir', async () => {
    // Arrange: a clip of 10 ms is shorter than half a frame
    const asset = makeAsset({ originalPath: ctx.media });
    const v = makeTrack('video');
    const req = request({}, { assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 10_000 }), makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 10_000, sourceOutUs: 3 * S })] });
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(req);
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'clip-too-short' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
  });

  it('test_exportService_enqueue_throws_cleans_temp_dir_releases_blocker_returns_INTERNAL', async () => {
    // Arrange
    const { runner } = stubRunner({ enqueue: () => { throw new Error('queue refused /Users/secret'); } });
    const b = blocker();
    // Act
    const r = await service(runner, b).start(request());
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'INTERNAL' });
    expect(JSON.stringify(r)).not.toContain('secret');
    expect(b.stop.mock.calls).toEqual([[9]]);
    expect(tmpEntries()).toEqual([]);
  });
});
