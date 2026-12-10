// clipSourceChain: the seek / fps / trim / scale / pad part of ONE clip, shared by the export segment pass and the
// preview's still frame (phase 09a). The first test pins the export graph before and after the extraction (NFR3).
import { describe, expect, it } from 'vitest';
import { clipSourceChain } from '@shared/export-compiler/clip-source-chain';
import { compileExport } from '@shared/export-compiler/compile-export';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

function compile(project: ReturnType<typeof makeProject>, assetId: string) {
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [assetId]: '/media/a.mp4' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data;
}
function twoTrackProject() {
  const asset = makeAsset();
  const lower = makeTrack('video', { order: 0 });
  const upper = makeTrack('video', { order: 1 });
  const project = makeProject({
    assets: [asset],
    tracks: [lower, upper],
    clips: [
      makeClip({ trackId: lower.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2 * S, audioEnabled: false }),
      makeClip({ trackId: upper.id, assetId: asset.id, timelineStartUs: 1 * S, sourceInUs: S / 2, sourceOutUs: S / 2 + 2 * S, audioEnabled: false }),
    ],
  });
  return { project, asset };
}

describe('compileExport graph (characterisation)', () => {
  it('test_exportCompiler_two_track_segment_inputs_preargs_unchanged_by_refactor', () => {
    // Arrange: the same two-track project as the graph pin below
    const { project, asset } = twoTrackProject();
    // Act
    const data = compile(project, asset.id);
    // Assert (NFR3, review M1): `-ss` is half a frame (16 666 us) before each cut and `-t` is the clip's length on the grid
    expect(data.segments[0]?.inputs.map((i) => i.preArgs)).toEqual([
      ['-ss', '0.000000', '-t', '2.000000'],
      ['-ss', '0.483334', '-t', '2.000000'],
    ]);
  });

  it.each([[1, 2], [3, 4], [7, 9], [29, 61]])('test_exportCompiler_clip_on_frames_%s_to_%s_keeps_the_t_argv_from_the_two_rounded_edges', (f0, f1) => {
    // Arrange: a clip that fills timeline frames [f0, f1) at 30 fps; `-t` was always frameToUs(f1) - frameToUs(f0), and that is NOT
    // always frameToUs(f1 - f0): the pairs below are chosen so that it differs by 1 us for some of them (see the guard further down)
    const asset = makeAsset();
    const track = makeTrack('video', { order: 0 });
    const start = frameToUs(f0, 30);
    const project = makeProject({ assets: [asset], tracks: [track], clips: [makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: start, sourceInUs: 0, sourceOutUs: frameToUs(f1, 30) - start, audioEnabled: false })] });
    // Act
    const data = compile(project, asset.id);
    // Assert: the clip's input is the only media input of the segment
    const fromEdges = ((frameToUs(f1, 30) - frameToUs(f0, 30)) / 1_000_000).toFixed(6);
    expect(data.segments[0]?.inputs[0]?.preArgs).toEqual(['-ss', '0.000000', '-t', fromEdges]);
  });

  it('test_exportCompiler_guard_the_t_pairs_include_one_where_edges_and_frame_count_differ_by_one_us', () => {
    // Arrange / Act: the pairs of the test above
    const pairs = [[1, 2], [3, 4], [7, 9], [29, 61]] as const;
    const differs = pairs.filter(([f0, f1]) => frameToUs(f1, 30) - frameToUs(f0, 30) !== frameToUs(f1 - f0, 30));
    // Assert: without such a pair, dropping the durationUs pass-through would go unnoticed
    expect(differs.length).toBeGreaterThanOrEqual(2);
  });

  it('test_exportCompiler_two_track_segment_graph_unchanged_by_refactor', () => {
    // Arrange: two video tracks, one 2 s clip each (the upper one starts 1 s in, 0.5 s into its source)
    const { project, asset } = twoTrackProject();
    // Act
    const data = compile(project, asset.id);
    // Assert
    expect(data.segments[0]?.filterGraph).toBe(
      '[0:v]fps=fps=30:start_time=0.000000:eof_action=pass,trim=end_frame=60,setpts=expr=PTS-STARTPTS,scale=w=1920:h=1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=w=1920:h=1080:x=(ow-iw)/2:y=(oh-ih)/2,format=pix_fmts=yuv420p,setsar=sar=1[l0];color=c=black:s=1920x1080:r=30:d=1.000000,format=pix_fmts=yuv420p,setsar=sar=1,trim=end_frame=30[l1];[l0][l1]concat=n=2:v=1:a=0[l2];color=c=black@0:s=1920x1080:r=30:d=1.000000,format=pix_fmts=yuva420p,setsar=sar=1,trim=end_frame=30[l3];[1:v]fps=fps=30:start_time=0.016666:eof_action=pass,trim=end_frame=60,setpts=expr=PTS-STARTPTS,scale=w=1920:h=1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=w=1920:h=1080:x=(ow-iw)/2:y=(oh-ih)/2,format=pix_fmts=yuva420p,setsar=sar=1[l4];[l3][l4]concat=n=2:v=1:a=0[l5];[l2][l5]overlay=x=0:y=0:format=auto[l6];[l6]format=pix_fmts=yuv420p[l7]',
    );
  });
});

describe('clipSourceChain', () => {
  it('test_clipSourceChain_one_frame_seeks_half_frame_early_and_trims_one_frame', () => {
    // Arrange: source time 2 s on the 30 fps grid, one 1080p frame
    const inUs = 2 * S;
    // Act
    const chain = clipSourceChain({ inUs, frames: 1, fps: 30, width: 1920, height: 1080, pix: 'yuv420p' });
    // Assert: half a frame (16 666 us) before the cut, one frame's worth of input, `fps` told where the cut is
    expect(chain.preArgs).toEqual(['-ss', '1.983334', '-t', '0.033333']);
    expect(chain.filters).toEqual([
      'fps=fps=30:start_time=0.016666:eof_action=pass',
      'trim=end_frame=1',
      'setpts=expr=PTS-STARTPTS',
      'scale=w=1920:h=1080:force_original_aspect_ratio=decrease:force_divisible_by=2',
      'pad=w=1920:h=1080:x=(ow-iw)/2:y=(oh-ih)/2',
      'format=pix_fmts=yuv420p',
      'setsar=sar=1',
    ]);
  });
});
