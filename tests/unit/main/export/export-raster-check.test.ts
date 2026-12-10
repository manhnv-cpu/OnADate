// Audit S-03 (closed here): what main accepts as a text picture in `export:start`. Pure: bytes and data in, a typed refusal out.
import { describe, expect, it } from 'vitest';
import type { ExportRequest } from '@shared/ipc-contract';
import type { ProjectV1 } from '@shared/project/project-types';
import { checkRasters } from '../../../../src/main/export/export-raster-check';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { solidPng } from '../../../support/png-fixture';

const MiB = 1024 * 1024;
type Raster = ExportRequest['rasters'][number];

/** A project with `texts` overlays and `cues` cues; ids are what the renderer would send pictures for. */
function projectWith(texts: number, cues = 0) {
  const tt = makeTrack('text');
  const ts = makeTrack('subtitle');
  const textOverlays = Array.from({ length: texts }, (_, k) => makeTextOverlay({ trackId: tt.id, timelineStartUs: k * 2_000_000 }));
  const subtitleCues = Array.from({ length: cues }, (_, k) => makeCue({ trackId: ts.id, startUs: k * 2_000_000, endUs: k * 2_000_000 + 1_000_000 }));
  const project: ProjectV1 = makeProject({ tracks: [tt, ts], textOverlays, subtitleCues });
  return { project, textIds: textOverlays.map((o) => o.id), cueIds: subtitleCues.map((c) => c.id) };
}
const pic = (refId: string, width = 40, height = 20): Raster => ({ refId, png: solidPng(width, height, [255, 255, 255, 255]), width, height });
const request = (project: ProjectV1, rasters: Raster[], over: Partial<ExportRequest> = {}): ExportRequest => ({ project, presetId: '1080p', quality: 1, burnSubtitles: true, outputPath: '/out/x.mp4', overwrite: false, rasters, ...over });
const reasonOf = (r: ReturnType<typeof checkRasters>) => (r.ok ? null : { code: r.error.code, reason: r.error.details?.reason });
const refused = (reason: string) => ({ code: 'VALIDATION_ERROR', reason });

describe('checkRasters', () => {
  it('test_checkRasters_exact_set_of_valid_pictures_accepted', () => {
    // Arrange: one overlay and one cue, a picture for each
    const { project, textIds, cueIds } = projectWith(1, 1);
    // Act
    const r = checkRasters(request(project, [pic(textIds[0] ?? ''), pic(cueIds[0] ?? '', 800, 70)]));
    // Assert
    expect(r).toEqual({ ok: true, data: {} });
  });

  it('test_checkRasters_no_rasters_and_no_text_accepted', () => {
    // Arrange + Act + Assert
    expect(checkRasters(request(makeProject(), []))).toEqual({ ok: true, data: {} });
  });

  it('test_checkRasters_unknown_ref_refused', () => {
    // Arrange: a picture for an id that is not in the project
    const { project } = projectWith(1);
    // Act
    const r = checkRasters(request(project, [pic('00000000-0000-4000-8000-00000000bbbb')]));
    // Assert
    expect(reasonOf(r)).toEqual(refused('raster-unknown-ref'));
  });

  it('test_checkRasters_duplicate_ref_refused', () => {
    // Arrange: the same id twice
    const { project, textIds } = projectWith(1);
    const id = textIds[0] ?? '';
    // Act
    const r = checkRasters(request(project, [pic(id), pic(id)]));
    // Assert
    expect(reasonOf(r)).toEqual(refused('raster-duplicate'));
  });

  it('test_checkRasters_missing_required_ref_refused', () => {
    // Arrange: two overlays, a picture for one
    const { project, textIds } = projectWith(2);
    // Act
    const r = checkRasters(request(project, [pic(textIds[0] ?? '')]));
    // Assert
    expect(reasonOf(r)).toEqual(refused('raster-missing'));
  });

  it('test_checkRasters_cue_raster_with_burn_off_refused', () => {
    // Arrange: subtitles are switched off, yet a cue picture is sent
    const { project, textIds, cueIds } = projectWith(1, 1);
    // Act
    const off = checkRasters(request(project, [pic(textIds[0] ?? ''), pic(cueIds[0] ?? '')], { burnSubtitles: false }));
    const offWithoutCue = checkRasters(request(project, [pic(textIds[0] ?? '')], { burnSubtitles: false }));
    // Assert: the cue is not "required" when burn is off, so its picture is an unknown ref
    expect(reasonOf(off)).toEqual(refused('raster-unknown-ref'));
    expect(offWithoutCue).toEqual({ ok: true, data: {} });
  });

  it('test_checkRasters_not_png_refused', () => {
    // Arrange: the right size of bytes, the wrong signature (a JPEG start, and a PNG with one byte of its signature changed)
    const { project, textIds } = projectWith(1);
    const id = textIds[0] ?? '';
    const jpeg = { ...pic(id), png: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]) };
    const almost = pic(id);
    almost.png[7] = 0x0b;
    // Act + Assert
    expect(reasonOf(checkRasters(request(project, [jpeg])))).toEqual(refused('raster-not-png'));
    expect(reasonOf(checkRasters(request(project, [almost])))).toEqual(refused('raster-not-png'));
    expect(reasonOf(checkRasters(request(project, [{ ...pic(id), png: new Uint8Array(0) }])))).toEqual(refused('raster-not-png'));
  });

  it('test_checkRasters_ihdr_size_mismatch_refused', () => {
    // Arrange: a 40x20 picture declared as 41x20 and as 40x21
    const { project, textIds } = projectWith(1);
    const id = textIds[0] ?? '';
    // Act
    const wide = checkRasters(request(project, [{ ...pic(id, 40, 20), width: 41 }]));
    const tall = checkRasters(request(project, [{ ...pic(id, 40, 20), height: 21 }]));
    // Assert
    expect(reasonOf(wide)).toEqual(refused('raster-size-mismatch'));
    expect(reasonOf(tall)).toEqual(refused('raster-size-mismatch'));
  });

  it('test_checkRasters_over_preset_size_or_8MiB_refused', () => {
    // Arrange: 1081 rows is taller than a 1080p frame (the IHDR matches, so only the preset limit can refuse it); and 8 MiB + 1 byte.
    // The picture of a text must fit the frame it is drawn on: a bigger one is a renderer bug or an attempt to exhaust memory.
    const { project, textIds } = projectWith(1);
    const id = textIds[0] ?? '';
    const tooTall = pic(id, 10, 1081);
    const heavy = { ...pic(id), png: new Uint8Array(8 * MiB + 1) };
    heavy.png.set(pic(id).png.subarray(0, 33)); // signature + IHDR intact: only the byte cap can refuse it
    // Act + Assert
    expect(reasonOf(checkRasters(request(project, [tooTall])))).toEqual(refused('raster-too-large'));
    expect(reasonOf(checkRasters(request(project, [pic(id, 1920, 1080)])))).toBeNull(); // exactly the preset size is fine
    expect(reasonOf(checkRasters(request(project, [heavy])))).toEqual(refused('raster-too-large'));
  });

  it('test_checkRasters_total_over_256MiB_refused', () => {
    // Arrange: 33 pictures of 8 MiB each (264 MiB), each under the per-picture cap; only the total can refuse
    const { project, textIds } = projectWith(33);
    const rasters = textIds.map((id) => {
      const r = pic(id);
      const png = new Uint8Array(8 * MiB);
      png.set(r.png.subarray(0, 33));
      return { ...r, png };
    });
    // Act
    const r = checkRasters(request(project, rasters));
    // Assert
    expect(reasonOf(r)).toEqual(refused('raster-too-large'));
  });
});
