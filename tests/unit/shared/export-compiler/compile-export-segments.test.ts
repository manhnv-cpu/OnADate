// compileExport for timelines that need several segments: windows, per-window inputs, audio once, concat list and mux.
import { describe, expect, it, vi } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportCompileInput, ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

vi.mock('@shared/export-compiler/stages/overlay-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/export-compiler/stages/overlay-stage')>();
  return { addTextOverlays: vi.fn(actual.addTextOverlays) };
});

const S = 1_000_000;
const TMP = '/tmp/export-AbCdEf';
function oneClip(seconds: number, o: { inUs?: number; audio?: boolean } = {}): ProjectV1 {
  const asset = makeAsset();
  const v = makeTrack('video');
  const inUs = o.inUs ?? 0;
  return makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceInUs: inUs, sourceOutUs: inUs + seconds * S, audioEnabled: o.audio ?? true })] });
}
function plan(project: ProjectV1, over: Partial<ExportCompileInput> = {}): ExportPlan {
  const r = compileExport({
    project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [],
    assetPaths: Object.fromEntries(project.assets.map((a) => [a.id, `/media/${a.id}.mp4`])),
    outputPartPath: '/out/video.part.mp4', tmpDir: TMP, ...over,
  });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data;
}

describe('compileExport (segments)', () => {
  it('test_compileExport_5min_project_12_segments_plus_audio_and_mux', () => {
    // Arrange + Act
    const p = plan(oneClip(300));
    // Assert
    expect(p.segments).toHaveLength(12);
    expect(p.audio).not.toBeNull();
    expect(p.mux.outputPath).toBe('/out/video.part.mp4');
    expect(p.segments.map((s) => s.outputPath.slice(TMP.length + 1))).toEqual(Array.from({ length: 12 }, (_, k) => `seg-${String(k).padStart(4, '0')}.mp4`));
    expect(p.segments.every((s) => s.outputArgs.slice(-2)[0] === '-n')).toBe(true);
    expect(p.durationUs).toBe(300 * S);
  });

  it('test_compileExport_clip_from_source_start_seeks_to_zero_never_negative', () => {
    // Arrange: the clip starts at source 0, so half a frame early would be before the file begins
    const p = plan(oneClip(10, { inUs: 0 }));
    // Act + Assert
    expect(p.segments[0]?.inputs[0]?.preArgs).toEqual(['-ss', '0.000000', '-t', '10.000000']);
  });

  it('test_compileExport_clip_spanning_cut_second_segment_ss_offset_on_frame_grid', () => {
    // Arrange: one 60 s clip that starts 5 s into its source; cuts at 25 s and 50 s
    const p = plan(oneClip(60, { inUs: 5 * S }));
    // Act
    const second = p.segments[1];
    // Assert: the second segment starts 25 s into the clip = 30 s into the source; the seek is half a frame (16 666 us) earlier
    expect(p.segments).toHaveLength(3);
    expect(second?.inputs[0]?.preArgs).toEqual(['-ss', '29.983334', '-t', '25.000000']);
    expect(p.segments[2]?.inputs[0]?.preArgs).toEqual(['-ss', '54.983334', '-t', '10.000000']);
  });

  it('test_compileExport_segment_inputs_only_clips_in_window', () => {
    // Arrange: three clips of 25 s back to back: each segment holds exactly one of them
    const asset = makeAsset();
    const v = makeTrack('video');
    const clips = [0, 1, 2].map((k) => makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: k * 25 * S, sourceOutUs: 25 * S }));
    const p = plan(makeProject({ assets: [asset], tracks: [v], clips }));
    // Act + Assert
    expect(p.segments.map((s) => s.inputs.length)).toEqual([1, 1, 1]);
    expect(p.segments.every((s) => s.inputs[0]?.preArgs[3] === '25.000000')).toBe(true);
  });

  it('test_compileExport_segment_args_frames_v_equals_window_frames_and_an', () => {
    // Arrange + Act
    const p = plan(oneClip(60));
    // Assert: 750 + 750 + 300 frames
    const frames = p.segments.map((s) => s.outputArgs[s.outputArgs.indexOf('-frames:v') + 1]);
    expect(frames).toEqual(['750', '750', '300']);
    expect(p.segments.every((s) => s.outputArgs.includes('-an'))).toBe(true);
    expect(p.segments.map((s) => s.durationUs)).toEqual([25 * S, 25 * S, 10 * S]);
  });

  it('test_compileExport_audio_pass_whole_timeline_no_video', () => {
    // Arrange + Act
    const p = plan(oneClip(60));
    // Assert: one audio pass for 60 s, nothing video in it
    expect(p.audio?.durationUs).toBe(60 * S);
    expect(p.audio?.filterGraph).toContain('atrim=end=60.000000');
    expect(p.audio?.filterGraph).not.toMatch(/scale|fps=|overlay/);
    expect(p.audio?.outputArgs).not.toContain('-an');
    expect(p.audio?.outputPath).toBe(`${TMP}/audio.m4a`);
    expect(p.audio?.inputs).toHaveLength(1);
  });

  it('test_compileExport_concat_list_relative_seg_names_only', () => {
    // Arrange + Act
    const p = plan(oneClip(60));
    // Assert
    const file = p.extraFiles[0];
    expect(p.extraFiles).toHaveLength(1);
    expect(file?.path).toBe(`${TMP}/segments.ffconcat`);
    const lines = (file?.contents ?? '').split('\n').filter(Boolean);
    expect(lines[0]).toBe('ffconcat version 1.0');
    expect(lines.slice(1)).toHaveLength(3);
    for (const line of lines.slice(1)) expect(line).toMatch(/^file seg-\d{4}\.mp4$/);
    expect(file?.contents).not.toMatch(/\/|safe/);
  });

  it('test_compileExport_mux_copy_maps_concat_video_and_audio_faststart', () => {
    // Arrange + Act
    const { mux, audio } = plan(oneClip(60));
    // Assert
    expect(mux.filterGraph).toBeNull();
    expect(mux.inputs).toEqual([
      { path: `${TMP}/segments.ffconcat`, preArgs: ['-f', 'concat'], kind: 'concat' },
      { path: audio?.outputPath, preArgs: [], kind: 'media' },
    ]);
    expect(mux.outputArgs).toEqual(['-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', '-n', '/out/video.part.mp4']);
  });

  it('test_compileExport_no_audible_clip_audio_null_mux_video_only', () => {
    // Arrange + Act
    const p = plan(oneClip(10, { audio: false }));
    // Assert
    expect(p.audio).toBeNull();
    expect(p.mux.inputs).toHaveLength(1);
    expect(p.mux.outputArgs).toEqual(['-map', '0:v:0', '-c', 'copy', '-movflags', '+faststart', '-n', '/out/video.part.mp4']);
  });

  it('test_compileExport_overlay_stage_called_once_per_window', async () => {
    // Arrange
    const stage = await import('@shared/export-compiler/stages/overlay-stage');
    vi.mocked(stage.addTextOverlays).mockClear();
    // Act
    const p = plan(oneClip(60));
    // Assert: one call per window, each with that window
    const calls = vi.mocked(stage.addTextOverlays).mock.calls;
    expect(calls).toHaveLength(p.segments.length);
    expect(calls.map((c) => [c[3].startF, c[3].endF])).toEqual([[0, 750], [750, 1500], [1500, 1800]]);
  });

  it('test_compileExport_segmentRule_override_is_used', () => {
    // Arrange + Act: rule {2 s, 1 s, 3 s} on 7 s
    const p = plan(oneClip(7), { segmentRule: { targetUs: 2 * S, minUs: 1 * S, maxUs: 3 * S } });
    // Assert
    expect(p.segments.map((s) => s.durationUs)).toEqual([frameToUs(60, 30), frameToUs(120, 30) - frameToUs(60, 30), frameToUs(210, 30) - frameToUs(120, 30)]);
  });

  it('test_compileExport_gap_crossing_a_cut_is_black_in_both_segments', () => {
    // Arrange: clip 0-10 s, then a hole from 10 s to 50 s, then clip 50-60 s
    const asset = makeAsset();
    const v = makeTrack('video');
    const clips = [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 10 * S }), makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 50 * S, sourceOutUs: 10 * S })];
    // Act
    const p = plan(makeProject({ assets: [asset], tracks: [v], clips }));
    // Assert: the middle segment has no input at all, just a black source
    expect(p.segments).toHaveLength(3);
    expect(p.segments[1]?.inputs).toHaveLength(0);
    expect(p.segments[1]?.filterGraph).toContain('color=c=black');
  });
});
