// Frame counts in the plan (T-046 fix round 1): a gap source is cut to its frame count (review H-1) and a segment pass states how many
// frames its file must hold (review M-2). No FFmpeg: the plan is data, these tests read it.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { Clip } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const f = (n: number): number => frameToUs(n, 30);
type Track = ReturnType<typeof makeTrack>;

function plan(tracks: Track[], clips: (assetId: string) => Clip[]): ExportPlan {
  const asset = makeAsset();
  const project = makeProject({ assets: [asset], tracks, clips: clips(asset.id) });
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/x.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data;
}
const clip = (t: Track, assetId: string, startF: number, lenF: number, audioEnabled = false): Clip =>
  makeClip({ trackId: t.id, assetId, timelineStartUs: f(startF), sourceInUs: 0, sourceOutUs: f(lenF), audioEnabled });

describe('compileExport frame counts', () => {
  it('test_compileExport_every_gap_chain_ends_in_trim_to_its_frame_count', () => {
    // Arrange (H-1): gaps of 1 frame at frame 1 (33 334 us after rounding) and of 3 frames at frame 5 on the lower track,
    // gaps of 4 and 2 frames on the upper one (black@0)
    const v1 = makeTrack('video', { order: 0 });
    const v2 = makeTrack('video', { order: 1 });
    // Act
    const graph = plan([v1, v2], (a) => [clip(v1, a, 0, 1), clip(v1, a, 2, 3), clip(v1, a, 8, 2), clip(v2, a, 4, 4)]).segments[0]?.filterGraph ?? '';
    // Assert: a `color` source is cut to the frames it stands for, whatever the microseconds say
    const gaps = graph.match(/color=[^[;]*/g) ?? [];
    expect(gaps).toHaveLength(4);
    for (const gap of gaps) expect(gap).toMatch(/,trim=end_frame=[1-9]\d*$/);
    expect(gaps.map((g) => Number(/trim=end_frame=(\d+)$/.exec(g)?.[1])).sort((x, y) => x - y)).toEqual([1, 2, 3, 4]);
    expect(gaps.find((g) => g.includes('d=0.033334'))).toMatch(/trim=end_frame=1$/);
  });

  it('test_compileExport_segment_pass_states_the_frame_count_it_must_produce_and_audio_and_mux_do_not', () => {
    // Arrange: 4 s at 30 fps with audio
    const v = makeTrack('video');
    // Act
    const p = plan([v], (a) => [clip(v, a, 0, 120, true)]);
    // Assert (M-2): main checks the finished segment file against this number before the mux
    expect(p.segments.map((s) => s.expectFrames)).toEqual([120]);
    expect(p.audio?.expectFrames).toBeUndefined();
    expect(p.mux.expectFrames).toBeUndefined();
  });
});
