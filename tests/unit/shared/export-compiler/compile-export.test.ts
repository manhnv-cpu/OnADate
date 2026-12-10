// compileExport for timelines up to 30 s (one segment). No FFmpeg: the plan is data, these tests read it.
import { describe, expect, it, vi } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportCompileInput, ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { Clip, ExportPresetId, ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

vi.mock('@shared/export-compiler/stages/color-adjust-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/export-compiler/stages/color-adjust-stage')>();
  return { colorAdjustFilters: vi.fn(actual.colorAdjustFilters) };
});

const S = 1_000_000;
const TMP = '/tmp/export-AbCdEf';
function setup(build: (v1: ReturnType<typeof makeTrack>, assetId: string) => Clip[], over: Partial<ProjectV1> = {}) {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0 });
  const project = makeProject({ assets: [asset], tracks: [v1], clips: build(v1, asset.id), ...over });
  return { project, asset, v1 };
}
function input(project: ProjectV1, over: Partial<ExportCompileInput> = {}): ExportCompileInput {
  return {
    project,
    presetId: '1080p',
    quality: 1,
    burnSubtitles: true,
    rasters: [],
    assetPaths: Object.fromEntries(project.assets.map((a) => [a.id, `/media/${a.id}.mp4`])),
    outputPartPath: '/out/video.part.mp4',
    tmpDir: TMP,
    ...over,
  };
}
const plan = (project: ProjectV1, over: Partial<ExportCompileInput> = {}): ExportPlan => {
  const r = compileExport(input(project, over));
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data;
};

describe('compileExport (one segment)', () => {
  it('test_compileExport_single_clip_trim_uses_ss_t_and_fps_cfr', () => {
    // Arrange: 4 s taken from 2 s into the source
    const { project, asset } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, sourceInUs: 2 * S, sourceOutUs: 6 * S })]);
    // Act
    const p = plan(project);
    // Assert
    expect(p.segments).toHaveLength(1);
    const seg = p.segments[0];
    expect(seg?.inputs).toEqual([{ path: `/media/${asset.id}.mp4`, preArgs: ['-ss', '1.983334', '-t', '4.000000'], kind: 'media' }]);
    // Assert: fps is told where the cut is (the half frame the seek went early), the piece is capped at its 120 frames, then stamps rebase to 0
    expect(seg?.filterGraph).toContain('fps=fps=30:start_time=0.016666:eof_action=pass,trim=end_frame=120,setpts=expr=PTS-STARTPTS,scale=');
    expect(seg?.filterGraph).toContain('scale=w=1920:h=1080:force_original_aspect_ratio=decrease');
    expect(seg?.outputArgs).toEqual(expect.arrayContaining(['-an', '-fps_mode', 'cfr', '-frames:v', '120', '-c:v', 'h264_videotoolbox', '-q:v', '60']));
    expect(seg?.outputArgs.slice(-2)).toEqual(['-n', `${TMP}/seg-0000.mp4`]);
    expect(seg?.outputPath).toBe(`${TMP}/seg-0000.mp4`);
  });

  it('test_compileExport_gap_between_clips_inserts_black_segment', () => {
    // Arrange: A 0-2 s, 1 s gap, B 3-5 s
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, timelineStartUs: 0, sourceOutUs: 2 * S }), makeClip({ trackId: v.id, assetId: a, timelineStartUs: 3 * S, sourceOutUs: 2 * S })]);
    // Act
    const g = plan(project).segments[0]?.filterGraph ?? '';
    // Assert
    expect(g).toContain('color=c=black:s=1920x1080:r=30:d=1.000000');
    expect(g).toContain('concat=n=3:v=1:a=0');
  });

  it('test_compileExport_two_tracks_upper_overlays_lower', () => {
    // Arrange: V1 0-4 s, V2 1-3 s
    const asset = makeAsset();
    const v1 = makeTrack('video', { order: 0 });
    const v2 = makeTrack('video', { order: 1 });
    const project = makeProject({
      assets: [asset],
      tracks: [v1, v2],
      clips: [makeClip({ trackId: v1.id, assetId: asset.id, sourceOutUs: 4 * S }), makeClip({ trackId: v2.id, assetId: asset.id, timelineStartUs: 1 * S, sourceOutUs: 2 * S })],
    });
    // Act
    const seg = plan(project).segments[0];
    // Assert: two inputs, the upper track has transparent gaps and is laid over the lower one
    expect(seg?.inputs).toHaveLength(2);
    expect(seg?.filterGraph).toContain('c=black@0');
    expect(seg?.filterGraph).toContain('format=pix_fmts=yuva420p');
    expect(seg?.filterGraph).toMatch(/overlay=x=0:y=0:format=auto/);
  });

  it('test_compileExport_vertical_preset_on_16x9_returns_VALIDATION_ERROR', () => {
    // Arrange
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a })]);
    // Act
    const r = compileExport(input(project, { presetId: 'vertical1080' as ExportPresetId }));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'preset-aspect' } } });
  });

  it('test_compileExport_empty_timeline_returns_VALIDATION_ERROR', () => {
    expect(compileExport(input(makeProject()))).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'empty-timeline' } } });
  });

  it('test_compileExport_asset_without_path_returns_VALIDATION_ERROR', () => {
    // Arrange
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a })]);
    // Act + Assert
    expect(compileExport(input(project, { assetPaths: {} }))).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'asset-path-missing' } } });
  });

  it('test_compileExport_audio_padded_trimmed_to_timeline_duration', () => {
    // Arrange
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, timelineStartUs: 1 * S, sourceOutUs: 3 * S })]);
    // Act
    const audio = plan(project).audio;
    // Assert
    expect(audio?.filterGraph).toContain('adelay=delays=48000S:all=1,asetpts=expr=N/SR/TB');
    expect(audio?.filterGraph).not.toContain('first_pts');
    expect(audio?.filterGraph).toContain('asetpts=expr=PTS-STARTPTS,apad,atrim=end=4.000000');
    expect(audio?.filterGraph).toContain('amix=inputs=1:normalize=0:duration=longest');
    expect(audio?.durationUs).toBe(4 * S);
    expect(audio?.outputArgs).toEqual(expect.arrayContaining(['-c:a', 'aac', '-ar', '48000']));
    expect(audio?.inputs[0]?.preArgs).toEqual(['-ss', '0.000000', '-t', '3.000000']);
  });

  it('test_compileExport_clip_audioEnabled_false_excluded', () => {
    // Arrange: two clips, the second muted by audioEnabled
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, sourceOutUs: 2 * S }), makeClip({ trackId: v.id, assetId: a, timelineStartUs: 2 * S, sourceOutUs: 2 * S, audioEnabled: false })]);
    // Act
    const audio = plan(project).audio;
    // Assert
    expect(audio?.inputs).toHaveLength(1);
    expect(audio?.filterGraph).toContain('amix=inputs=1');
  });

  it('test_compileExport_clip_1us_off_grid_ss_t_on_frame_boundaries', () => {
    // Arrange: start, source-in and end each 1 us after a frame boundary
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, timelineStartUs: frameToUs(30, 30) + 1, sourceInUs: frameToUs(60, 30) + 1, sourceOutUs: frameToUs(60, 30) + 1 + 2 * S })]);
    // Act
    const seg = plan(project).segments[0];
    // Assert: the 1 s gap is a whole number of frames, ss = frame 60, t = 60 frames
    expect(seg?.inputs[0]?.preArgs).toEqual(['-ss', '1.983334', '-t', '2.000000']);
    expect(seg?.filterGraph).toContain('d=1.000000');
    expect(seg?.outputArgs).toEqual(expect.arrayContaining(['-frames:v', '90']));
  });

  it('test_compileExport_durationUs_is_frame_rounded_timeline_end', () => {
    // Arrange: the clip ends 10 us past frame 120
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a, sourceOutUs: 4 * S + 10 })]);
    // Act + Assert
    expect(plan(project).durationUs).toBe(4 * S);
  });

  it('test_compileExport_stage_emitting_slash_option_returns_VALIDATION_ERROR', async () => {
    // Arrange: a later phase's stage returns a filter that would read a file
    const stage = await import('@shared/export-compiler/stages/color-adjust-stage');
    vi.mocked(stage.colorAdjustFilters).mockReturnValueOnce(['hue=/s=/etc/passwd']);
    const { project } = setup((v, a) => [makeClip({ trackId: v.id, assetId: a })]);
    // Act
    const r = compileExport(input(project));
    // Assert: no ExportPlan, so nothing is spawned
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  });

  it('test_compileExport_app_graphs_never_use_test_only_filters', () => {
    // Arrange: a 60 s project with two tracks, a gap, audio off/on, three segments
    const asset = makeAsset();
    const v1 = makeTrack('video', { order: 0 });
    const v2 = makeTrack('video', { order: 1 });
    const project = makeProject({
      assets: [asset],
      tracks: [v1, v2],
      clips: [
        makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 10 * S }),
        makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 15 * S, sourceOutUs: 10 * S, audioEnabled: false }),
        makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 25 * S, sourceOutUs: 10 * S }),
        makeClip({ trackId: v2.id, assetId: asset.id, timelineStartUs: 5 * S, sourceOutUs: 10 * S }),
        makeClip({ trackId: v2.id, assetId: asset.id, timelineStartUs: 50 * S, sourceOutUs: 10 * S }),
      ],
    });
    // Act
    const p = plan(project);
    const graphs = [p.audio?.filterGraph, ...p.segments.map((s) => s.filterGraph)];
    // Assert
    expect(p.segments.length).toBeGreaterThanOrEqual(2);
    expect(graphs.every((g) => typeof g === 'string' && g.length > 0)).toBe(true);
    for (const g of graphs) expect(g).not.toMatch(/\b(ssim|aevalsrc|sine|testsrc2|pan)\b/);
  });
});
