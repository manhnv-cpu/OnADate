// Audit S-03 (T-046 fix round 1): the raster PNGs of text overlays are not accepted until P10 validates them (refId must name a text
// overlay or subtitle cue of the project, bytes capped). Until then the renderer sends none (collectExportRasters returns []).
import { describe, expect, it } from 'vitest';
import { blocker, errorOf, request, service, stubRunner, tmpEntries, useServiceDirs } from './export-service-harness';

useServiceDirs();

describe('exportService.start rasters', () => {
  it('test_exportService_start_with_a_raster_not_in_the_project_is_refused_VALIDATION_ERROR_and_writes_nothing', async () => {
    // Arrange: one raster under a random uuid
    const { runner, specs } = stubRunner();
    const b = blocker();
    const req = request({ rasters: [{ refId: '00000000-0000-4000-8000-00000000bbbb', png: new Uint8Array([137, 80, 78, 71]), width: 2, height: 2 }] });
    // Act
    const r = await service(runner, b).start(req);
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'rasters-unsupported' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
    expect(b.start).not.toHaveBeenCalled();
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
