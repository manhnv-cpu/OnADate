// Boundaries of checkRasters (audit S-03): exactly at a limit is accepted, one over is refused; frame width; IHDR chunk shape.
import { describe, expect, it } from 'vitest';
import type { ExportRequest } from '@shared/ipc-contract';
import { checkRasters, MAX_RASTER_BYTES, MAX_RASTER_TOTAL_BYTES } from '../../../../src/main/export/export-raster-check';
import { makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { solidPng } from '../../../support/png-fixture';

const MiB = 1024 * 1024;
type Raster = ExportRequest['rasters'][number];

function projectWith(texts: number) {
  const tt = makeTrack('text');
  const overlays = Array.from({ length: texts }, (_, k) => makeTextOverlay({ trackId: tt.id, timelineStartUs: k * 2_000_000 }));
  return { project: makeProject({ tracks: [tt], textOverlays: overlays }), ids: overlays.map((o) => o.id) };
}
const pic = (refId: string, width = 40, height = 20): Raster => ({ refId, png: solidPng(width, height, [255, 255, 255, 255]), width, height });
/** A picture whose bytes are padded with zeros to exactly `bytes` (signature and IHDR stay intact; the check reads only those). */
const padded = (refId: string, bytes: number): Raster => {
  const r = pic(refId);
  const png = new Uint8Array(bytes);
  png.set(r.png.subarray(0, 33));
  return { ...r, png };
};
const request = (project: ExportRequest['project'], rasters: Raster[]): ExportRequest => ({ project, presetId: '1080p', quality: 1, burnSubtitles: true, outputPath: '/out/x.mp4', overwrite: false, rasters });
const reasonOf = (r: ReturnType<typeof checkRasters>) => (r.ok ? null : r.error.details?.reason);

describe('checkRasters limits', () => {
  it('test_checkRasters_constants_are_the_literal_8MiB_and_256MiB', () => {
    // Arrange + Act + Assert: the phase limits, written out so that a changed constant fails here
    expect(MAX_RASTER_BYTES).toBe(8 * MiB);
    expect(MAX_RASTER_TOTAL_BYTES).toBe(256 * MiB);
  });

  it('test_checkRasters_exactly_8MiB_picture_accepted_and_one_more_byte_refused', () => {
    // Arrange
    const { project, ids } = projectWith(1);
    const id = ids[0] ?? '';
    // Act
    const exact = checkRasters(request(project, [padded(id, 8 * MiB)]));
    const over = checkRasters(request(project, [padded(id, 8 * MiB + 1)]));
    // Assert
    expect(exact).toEqual({ ok: true, data: {} });
    expect(reasonOf(over)).toBe('raster-too-large');
  });

  it('test_checkRasters_exactly_256MiB_total_accepted_and_1KiB_more_refused', () => {
    // Arrange: 32 pictures of 8 MiB = exactly 256 MiB; then 32 of them plus a 33rd picture of 1 KiB (each picture is within its own cap)
    const { project, ids } = projectWith(32);
    const { project: project33, ids: ids33 } = projectWith(33);
    // Act
    const atCap = checkRasters(request(project, ids.map((id) => padded(id, 8 * MiB))));
    const over = checkRasters(request(project33, ids33.map((id, k) => padded(id, k < 32 ? 8 * MiB : 1024))));
    // Assert
    expect(atCap).toEqual({ ok: true, data: {} });
    expect(reasonOf(over)).toBe('raster-too-large');
  });

  it('test_checkRasters_picture_wider_than_the_preset_frame_refused_and_exact_width_accepted', () => {
    // Arrange: the 1080p preset frame is 1920 wide
    const { project, ids } = projectWith(1);
    const id = ids[0] ?? '';
    // Act
    const tooWide = checkRasters(request(project, [pic(id, 1921, 10)]));
    const exact = checkRasters(request(project, [pic(id, 1920, 10)]));
    // Assert
    expect(reasonOf(tooWide)).toBe('raster-too-large');
    expect(exact).toEqual({ ok: true, data: {} });
  });

  it('test_checkRasters_first_chunk_length_not_13_or_type_not_IHDR_refused_as_not_png', () => {
    // Arrange: a good PNG, then (a) the IHDR length field set to 12, (b) the chunk type changed to IHDX
    const { project, ids } = projectWith(1);
    const id = ids[0] ?? '';
    const badLength = pic(id);
    badLength.png[11] = 12;
    const badType = pic(id);
    badType.png[15] = 0x58;
    // Act
    const a = checkRasters(request(project, [badLength]));
    const b = checkRasters(request(project, [badType]));
    // Assert
    expect(reasonOf(a)).toBe('raster-not-png');
    expect(reasonOf(b)).toBe('raster-not-png');
  });
});
