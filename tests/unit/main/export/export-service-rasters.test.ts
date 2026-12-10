// Audit S-03 (closed by P10a): the text pictures of an export request are checked by checkRasters before one byte is written, then
// written one at a time. Until P10a every raster was refused with `rasters-unsupported`.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ExportRequest } from '@shared/ipc-contract';
import { validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { makeAsset, makeClip, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { solidPng } from '../../../support/png-fixture';
import { blocker, ctx, errorOf, request, S, service, stubRunner, tmpEntries, useServiceDirs } from './export-service-harness';

// How many PNG writes are in flight at once (each write yields for a few ms so that parallel writes overlap).
const writes = vi.hoisted(() => ({ now: 0, max: 0 }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  const writeFile: typeof actual.writeFile = async (...args) => {
    writes.now += 1;
    writes.max = Math.max(writes.max, writes.now);
    try {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return await actual.writeFile(...args);
    } finally {
      writes.now -= 1;
    }
  };
  return { ...actual, writeFile };
});

useServiceDirs();

/** A request whose project has `count` text overlays and a picture for each. */
function requestWithText(count: number, over: Partial<ExportRequest> = {}): { req: ExportRequest; ids: string[] } {
  const asset = makeAsset({ originalPath: ctx.media });
  const video = makeTrack('video');
  const text = makeTrack('text');
  const overlays = Array.from({ length: count }, (_, k) => makeTextOverlay({ trackId: text.id, timelineStartUs: k * S, durationUs: S }));
  const project = makeProject({ assets: [asset], tracks: [video, text], clips: [makeClip({ trackId: video.id, assetId: asset.id, sourceOutUs: 3 * S })], textOverlays: overlays });
  const rasters = overlays.map((o, k) => ({ refId: o.id, png: solidPng(40 + k, 20, [255, 255, 255, 255]), width: 40 + k, height: 20 }));
  return { req: request({ project, rasters, ...over }), ids: overlays.map((o) => o.id) };
}

describe('exportService.start rasters', () => {
  it('test_exportService_start_with_a_raster_not_in_the_project_is_refused_VALIDATION_ERROR_and_writes_nothing', async () => {
    // Arrange: one raster under a random uuid
    const { runner, specs } = stubRunner();
    const b = blocker();
    const req = request({ rasters: [{ refId: '00000000-0000-4000-8000-00000000bbbb', png: new Uint8Array([137, 80, 78, 71]), width: 2, height: 2 }] });
    // Act
    const r = await service(runner, b).start(req);
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'raster-unknown-ref' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
    expect(b.start).not.toHaveBeenCalled();
  });

  it('test_exportService_start_with_a_missing_picture_is_refused_before_anything_is_written', async () => {
    // Arrange: an overlay that shows, no picture sent
    const { req } = requestWithText(1, { rasters: [] });
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(req);
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'raster-missing' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
  });

  it('test_exportService_valid_rasters_written_one_at_a_time_then_job_starts', async () => {
    // Arrange
    const { req, ids } = requestWithText(3);
    const { runner, specs } = stubRunner();
    writes.max = 0;
    // Act
    const r = await service(runner).start(req);
    // Assert: the job started; each picture is a 0600 file with the exact bytes; ffmpeg gets them as looped image2 inputs; never two writes at once
    expect(r.ok).toBe(true);
    expect(specs).toHaveLength(1);
    expect(writes.max).toBe(1);
    const dir = join(ctx.exportTmp, tmpEntries()[0] ?? '');
    for (const [k, id] of ids.entries()) {
      const path = join(dir, `raster-${id}.png`);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(Buffer.compare(readFileSync(path), Buffer.from(req.rasters[k]?.png ?? new Uint8Array()))).toBe(0);
      expect(specs[0]?.tempPaths).toContain(path);
    }
    const steps = specs[0]?.steps ?? [];
    const args = steps.flatMap((s) => s.args);
    expect(args.filter((a) => a === '-loop')).toHaveLength(3);
    expect(args.filter((a) => a === 'image2')).toHaveLength(3);
    for (const step of steps) expect(validateFfmpegArgs(step.args)).toEqual({ ok: true });
  });

  it('test_exportService_start_without_rasters_is_not_affected', async () => {
    // Arrange
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request());
    // Assert
    expect(r.ok).toBe(true);
    expect(specs).toHaveLength(1);
  });
});
