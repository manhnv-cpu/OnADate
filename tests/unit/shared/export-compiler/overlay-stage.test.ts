// Text overlays and burned-in subtitles in the export graph (ADR-005 a3): one looped PNG input per visible stretch of an item in a
// segment window, placed in time by `concat` with transparent gaps, then `overlay`. No FFmpeg: the plan is data, these tests read it.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportCompileInput, ExportPlan, RasterRef } from '@shared/export-compiler/export-compiler-types';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import type { ProjectV1 } from '@shared/project/project-types';
import { SUBTITLE_POSITION, overlayOriginPx } from '@shared/text-overlay/overlay-geometry';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

const F = (frame: number): number => frameToUs(frame, 30);
const TMP = '/tmp/export-AbCdEf';

/** A project with one video clip of `seconds`, plus whatever `build` adds (tracks, overlays, cues). */
function setup(seconds: number, build: (tracks: { text: ReturnType<typeof makeTrack>; sub: ReturnType<typeof makeTrack> }) => Partial<ProjectV1>) {
  const asset = makeAsset();
  const video = makeTrack('video');
  const text = makeTrack('text', { order: 1 });
  const sub = makeTrack('subtitle');
  const extra = build({ text, sub });
  const project = makeProject({ assets: [asset], tracks: [video, text, sub, ...(extra.tracks ?? [])], clips: [makeClip({ trackId: video.id, assetId: asset.id, sourceOutUs: seconds * 1_000_000 })], textOverlays: extra.textOverlays ?? [], subtitleCues: extra.subtitleCues ?? [] });
  return { project, assetId: asset.id };
}
const raster = (id: string, width = 300, height = 60): RasterRef => ({ refId: id, path: `${TMP}/raster-${id}.png`, width, height });
function input(project: ProjectV1, rasters: RasterRef[], over: Partial<ExportCompileInput> = {}): ExportCompileInput {
  return { project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters, assetPaths: Object.fromEntries(project.assets.map((a) => [a.id, `/media/${a.id}.mp4`])), outputPartPath: '/out/video.part.mp4', tmpDir: TMP, ...over };
}
const plan = (project: ProjectV1, rasters: RasterRef[], over: Partial<ExportCompileInput> = {}): ExportPlan => {
  const r = compileExport(input(project, rasters, over));
  if (!r.ok) throw new Error(`compile failed: ${r.error.code} ${JSON.stringify(r.error.details)}`);
  return r.data;
};
const imageInputs = (pass: ExportPlan['segments'][number]) => pass.inputs.filter((i) => i.kind === 'image');

describe('overlayStage', () => {
  it('test_overlayStage_text_in_window_adds_one_image_input_with_loop_framerate_t', () => {
    // Arrange: 10 s clip, a 2 s overlay from 2 s (frames 60-120 at 30 fps)
    const o = makeTextOverlay({ trackId: '', timelineStartUs: F(60), durationUs: F(60) });
    const { project } = setup(10, ({ text }) => ({ textOverlays: [{ ...o, trackId: text.id }] }));
    const r = raster(o.id);
    // Act
    const seg = plan(project, [r]).segments[0];
    // Assert: one looped PNG, as long as the item shows, at the project frame rate
    expect(imageInputs(seg as never)).toEqual([{ path: r.path, preArgs: ['-pattern_type', 'none', '-loop', '1', '-framerate', '30', '-t', '2.000000'], kind: 'image' }]); // audit S-03: image2 never reads a pattern
    const graph = seg?.filterGraph ?? '';
    expect(graph).toContain('trim=end_frame=60,setpts=expr=PTS-STARTPTS,format=pix_fmts=yuva420p,setsar=sar=1');
    // Assert: transparent gaps of 2 s before and 6 s after (60 and 180 frames), the size of the picture, joined with the picture
    expect(graph).toContain('color=c=black@0:s=300x60:r=30:d=2.000000');
    expect(graph).toContain('color=c=black@0:s=300x60:r=30:d=6.000000');
    expect(graph).toContain('concat=n=3:v=1:a=0');
    expect(graph).toMatch(/overlay=x=\d+:y=\d+:format=auto/);
  });

  it('test_overlayStage_pre_gap_frames_local_to_window', () => {
    // Arrange: 40 s clip, overlay 32-34 s. The default rule cuts at 25 s, so the second window starts at frame 750 and the overlay
    // (frames 960-1020) starts 210 frames into it, with 180 frames of the window left after it.
    const o = makeTextOverlay({ trackId: '', timelineStartUs: F(960), durationUs: F(60) });
    const { project } = setup(40, ({ text }) => ({ textOverlays: [{ ...o, trackId: text.id }] }));
    // Act
    const p = plan(project, [raster(o.id, 200, 50)]);
    // Assert
    expect(p.segments).toHaveLength(2);
    expect(imageInputs(p.segments[0] as never)).toEqual([]);
    expect(p.segments[0]?.filterGraph).not.toContain('black@0');
    const second = p.segments[1];
    expect(imageInputs(second as never)).toHaveLength(1);
    expect(second?.filterGraph).toContain('color=c=black@0:s=200x50:r=30:d=7.000000,format=pix_fmts=yuva420p,setsar=sar=1,trim=end_frame=210');
    expect(second?.filterGraph).toContain('color=c=black@0:s=200x50:r=30:d=6.000000,format=pix_fmts=yuva420p,setsar=sar=1,trim=end_frame=180');
    expect(second?.filterGraph).toContain('trim=end_frame=60,setpts=expr=PTS-STARTPTS,format=pix_fmts=yuva420p');
  });

  it('test_overlayStage_item_at_the_start_or_end_of_the_window_has_no_zero_length_gap', () => {
    // Arrange: overlay over the whole 4 s clip
    const o = makeTextOverlay({ trackId: '', timelineStartUs: 0, durationUs: F(120) });
    const { project } = setup(4, ({ text }) => ({ textOverlays: [{ ...o, trackId: text.id }] }));
    // Act
    const seg = plan(project, [raster(o.id)]).segments[0];
    // Assert: just the picture, no concat and no empty gap
    expect(seg?.filterGraph).not.toContain('black@0');
    expect(seg?.filterGraph).not.toContain('concat=n=');
    expect(imageInputs(seg as never)).toHaveLength(1);
  });

  it('test_overlayStage_graph_passes_validateFilterScript', () => {
    // Arrange: a text overlay and two cues, one of them off the frame grid
    const o = makeTextOverlay({ trackId: '', timelineStartUs: F(30), durationUs: F(45) });
    const c1 = makeCue({ trackId: '', startUs: F(10), endUs: F(50) });
    const c2 = makeCue({ trackId: '', startUs: 2_017_000, endUs: 3_149_999 });
    const { project } = setup(6, ({ text, sub }) => ({ textOverlays: [{ ...o, trackId: text.id }], subtitleCues: [{ ...c1, trackId: sub.id }, { ...c2, trackId: sub.id }] }));
    // Act
    const p = plan(project, [raster(o.id), raster(c1.id), raster(c2.id)]);
    // Assert
    expect(p.segments.length).toBeGreaterThan(0);
    for (const s of p.segments) expect(validateFilterScript(s.filterGraph ?? '')).toEqual({ ok: true, data: {} });
    expect(imageInputs(p.segments[0] as never)).toHaveLength(3); // the text and the two cues (they do not overlap: frames 10-50 and 61-94)
  });

  it('test_overlayStage_burn_false_adds_no_cue_input', () => {
    // Arrange: one overlay and one cue, subtitles switched off
    const o = makeTextOverlay({ trackId: '', durationUs: F(30) });
    const c = makeCue({ trackId: '', endUs: F(30) });
    const { project } = setup(4, ({ text, sub }) => ({ textOverlays: [{ ...o, trackId: text.id }], subtitleCues: [{ ...c, trackId: sub.id }] }));
    // Act
    const seg = plan(project, [raster(o.id)], { burnSubtitles: false }).segments[0];
    // Assert: only the text picture is an input; the cue's raster is not even sent
    expect(imageInputs(seg as never).map((i) => i.path)).toEqual([raster(o.id).path]);
  });

  it('test_overlayStage_draw_order_text_by_track_then_cue', () => {
    // Arrange: text on a high track listed first in the project, text on a low track, then a cue; all show in the same frames
    const high = makeTrack('text', { order: 7 });
    const low = makeTrack('text', { order: 2 });
    const onHigh = makeTextOverlay({ trackId: high.id, durationUs: F(30) });
    const onLow = makeTextOverlay({ trackId: low.id, durationUs: F(30) });
    const c = makeCue({ trackId: '', endUs: F(30) });
    const { project } = setup(4, ({ sub }) => ({ tracks: [high, low], textOverlays: [onHigh, onLow], subtitleCues: [{ ...c, trackId: sub.id }] }));
    // Act
    const seg = plan(project, [raster(onHigh.id), raster(onLow.id), raster(c.id)]).segments[0];
    // Assert: inputs (and so the overlay chain) follow low track, high track, cue: the cue is drawn last, on top
    expect(imageInputs(seg as never).map((i) => i.path)).toEqual([raster(onLow.id).path, raster(onHigh.id).path, raster(c.id).path]);
    expect(seg?.filterGraph?.match(/overlay=x=/g)).toHaveLength(3);
  });

  it('test_overlayStage_cue_uses_fixed_subtitle_position_and_text_its_own', () => {
    // Arrange: a cue and a topLeft text overlay at 1080p
    const o = makeTextOverlay({ trackId: '', durationUs: F(30), position: { x: 0.25, y: 0.1, anchor: 'topLeft' } });
    const c = makeCue({ trackId: '', endUs: F(30) });
    const { project } = setup(4, ({ text, sub }) => ({ textOverlays: [{ ...o, trackId: text.id }], subtitleCues: [{ ...c, trackId: sub.id }] }));
    const ro = raster(o.id, 400, 80);
    const rc = raster(c.id, 801, 77);
    // Act
    const graph = plan(project, [ro, rc]).segments[0]?.filterGraph ?? '';
    // Assert
    const at = (r: RasterRef, pos: Parameters<typeof overlayOriginPx>[0]): string => {
      const { x, y } = overlayOriginPx(pos, r, { width: 1920, height: 1080 });
      return `overlay=x=${x}:y=${y}:format=auto`;
    };
    expect(graph).toContain(at(ro, o.position));
    expect(graph).toContain(at(rc, SUBTITLE_POSITION));
  });

  it('test_overlayStage_missing_raster_throws_raster_missing', () => {
    // Arrange: an overlay that shows, and no raster for it (main's checkRasters refuses this first; the compiler must not draw nothing silently)
    const o = makeTextOverlay({ trackId: '', durationUs: F(30) });
    const { project } = setup(4, ({ text }) => ({ textOverlays: [{ ...o, trackId: text.id }] }));
    // Act + Assert
    expect(() => compileExport(input(project, []))).toThrow('raster-missing');
  });

  it('test_overlayStage_no_text_leaves_the_graph_unchanged', () => {
    // Arrange: a project without text, cues or rasters
    const { project } = setup(4, () => ({}));
    // Act
    const seg = plan(project, []).segments[0];
    // Assert
    expect(imageInputs(seg as never)).toEqual([]);
    expect(seg?.filterGraph).not.toContain('overlay');
  });

  it('test_overlayStage_dense_cues_in_one_window_are_refused_too_many_inputs', () => {
    // Arrange: 70 cues one after another inside one 25 s window, plus the clip = 71 inputs (> 64)
    const cues = Array.from({ length: 70 }, (_, k) => makeCue({ trackId: '', startUs: F(k * 10), endUs: F(k * 10 + 8) }));
    const { project } = setup(24, ({ sub }) => ({ subtitleCues: cues.map((c) => ({ ...c, trackId: sub.id })) }));
    // Act
    const r = compileExport(input(project, cues.map((c) => raster(c.id))));
    // Assert
    expect(r.ok ? null : r.error).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'too-many-inputs' } });
  });
});
