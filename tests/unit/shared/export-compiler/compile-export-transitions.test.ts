// compileExport with transitions (P12b): a crossfade keeps the whole incoming clip and overlaps it, a stale one is a hard cut, a fade
// is drawn only on the piece that holds the clip's first / last frame, and colour is applied before the fade (the preview's order).
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportCompileInput, ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { ColorAdjustEffect, ProjectV1, Transition } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack, makeTransition, nextId } from '../../../support/project-builder';

const S = 1_000_000;
const HALF_FRAME_US = 16_666; // floor(33 333 / 2), clip-source-chain.ts

function plan(project: ProjectV1, over: Partial<ExportCompileInput> = {}): ExportPlan {
  const r = compileExport({
    project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [],
    assetPaths: Object.fromEntries(project.assets.map((a) => [a.id, `/media/${a.id}.mp4`])),
    outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf', ...over,
  });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data;
}

/** A 0-3 s, B (source `bInUs`..+3 s) at `bStartUs`, on one video track; `kinds` build the transitions from the two clips. */
function pair(bStartUs: number, o: { bInUs?: number; transitions?: (a: string, b: string, track: string) => Transition[] } = {}): ProjectV1 {
  const asset = makeAsset();
  const v = makeTrack('video');
  const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 3 * S });
  const bIn = o.bInUs ?? 0;
  const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: bStartUs, sourceInUs: bIn, sourceOutUs: bIn + 3 * S });
  const transitions = o.transitions ? o.transitions(a.id, b.id, v.id) : [makeTransition({ trackId: v.id, kind: 'crossfade', fromClipId: a.id, toClipId: b.id, durationUs: S })];
  return makeProject({ assets: [asset], tracks: [v], clips: [a, b], transitions });
}

describe('compileExport crossfade', () => {
  it('test_compileExport_crossfade_to_input_seeks_from_source_in_not_shifted_by_overlap', () => {
    // Arrange: B's source starts at 1 s and its first second overlaps A
    const p = plan(pair(2 * S, { bInUs: S }));
    // Act
    const inputs = p.segments[0]?.inputs ?? [];
    // Assert: B is decoded from its own start (1 s minus half a frame), a whole 3 s of it
    expect(inputs.map((i) => i.preArgs)).toEqual([
      ['-ss', '0.000000', '-t', '3.000000'],
      ['-ss', usToSeek(S - HALF_FRAME_US), '-t', '3.000000'],
    ]);
  });

  it('test_compileExport_crossfade_segment_expectFrames_equals_window_frames', () => {
    // Arrange: 3 s + 3 s - 1 s = 5 s = 150 frames
    const p = plan(pair(2 * S));
    // Act
    const seg = p.segments[0];
    // Assert
    expect(p.segments).toHaveLength(1);
    expect(seg?.expectFrames).toBe(150);
    expect(seg?.durationUs).toBe(5 * S);
    expect(seg?.outputArgs).toContain('150');
    expect(seg?.filterGraph).toContain('xfade=transition=fade:duration=1.000000:offset=2.000000');
    expect(p.durationUs).toBe(5 * S);
  });

  it('test_compileExport_stale_crossfade_emits_concat_without_xfade', () => {
    // Arrange: the record says 1 s but B starts exactly where A ends: no overlap, a hard cut (D5)
    const p = plan(pair(3 * S));
    // Act
    const seg = p.segments[0];
    // Assert
    expect(seg?.filterGraph).not.toContain('xfade');
    expect(seg?.filterGraph).toContain('concat=n=2:v=1:a=0');
    expect(seg?.expectFrames).toBe(180);
  });

  it('test_compileExport_crossfade_overlap_cut_at_zone_edge_second_segment_plain_b', () => {
    // Arrange: a cut at 4 s (frame 120) is the edge of the transition zone, the first window ends inside B
    const p = plan(pair(2 * S, { bInUs: S }), { segmentRule: { targetUs: 4 * S, minUs: 3 * S, maxUs: 4 * S } });
    // Act
    const [first, second] = p.segments;
    // Assert: window 1 has A (90 frames) and B (60 frames) overlapped by 30: 120 frames; window 2 is B alone from 2 s into its clip
    expect(first?.expectFrames).toBe(120);
    expect(first?.filterGraph).toContain('xfade=transition=fade:duration=1.000000:offset=2.000000');
    expect(first?.inputs[1]?.preArgs).toEqual(['-ss', usToSeek(S - HALF_FRAME_US), '-t', '2.000000']);
    expect(second?.expectFrames).toBe(30);
    expect(second?.filterGraph).not.toContain('xfade');
    expect(second?.inputs[0]?.preArgs).toEqual(['-ss', usToSeek(3 * S - HALF_FRAME_US), '-t', '1.000000']);
  });
});

describe('compileExport fades', () => {
  it('test_compileExport_fade_clip_split_across_segments_fades_only_first_and_last_piece', () => {
    // Arrange: one 8 s clip, 1 s fade in and 1 s fade out, cut into 3 windows by a small segment rule (cuts at frames 90 and 180)
    const asset = makeAsset();
    const v = makeTrack('video');
    const c = makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 8 * S });
    const transitions = [
      makeTransition({ trackId: v.id, kind: 'fadeFromBlack', fromClipId: null, toClipId: c.id, durationUs: S }),
      makeTransition({ trackId: v.id, kind: 'fadeToBlack', fromClipId: c.id, toClipId: null, durationUs: S }),
    ];
    // Act
    const p = plan(makeProject({ assets: [asset], tracks: [v], clips: [c], transitions }), { segmentRule: { targetUs: 3 * S, minUs: 2 * S, maxUs: 4 * S } });
    const graphs = p.segments.map((s) => s.filterGraph ?? '');
    // Assert
    expect(p.segments.map((s) => s.expectFrames)).toEqual([90, 90, 60]);
    expect(graphs[0]).toContain('fade=t=in:start_frame=0:nb_frames=29:color=black');
    expect(graphs[0]).not.toContain('fade=t=out');
    expect(graphs[1]).not.toContain('fade=');
    expect(graphs[2]).toContain('fade=t=out:start_frame=30:nb_frames=29:color=black');
    expect(graphs[2]).not.toContain('fade=t=in');
  });

  it('test_compileExport_colour_then_fade_order_in_clip_chain_colour_before_fade', () => {
    // Arrange: a brightened clip that fades in: the colour is applied first, then the fade takes it to black (the preview does the same)
    const asset = makeAsset();
    const v = makeTrack('video');
    const colour: ColorAdjustEffect = { id: nextId(), kind: 'colorAdjust', brightness: 0.25, contrast: 1.2, saturation: 0.5 };
    const c = makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 3 * S, effects: [colour] });
    const fade = makeTransition({ trackId: v.id, kind: 'fadeFromBlack', fromClipId: null, toClipId: c.id, durationUs: S });
    // Act
    const graph = plan(makeProject({ assets: [asset], tracks: [v], clips: [c], transitions: [fade] })).segments[0]?.filterGraph ?? '';
    // Assert: pad/format/setsar, then lutyuv, hue, then fade
    expect(graph).toContain('setsar=sar=1,lutyuv=y=(val-128)*1.200000+191.750000,hue=s=0.500000,fade=t=in:start_frame=0:nb_frames=29:color=black');
  });

  it('test_compileExport_fade_on_crossfade_clips_both_apply_before_the_xfade', () => {
    // Arrange: A fades out at its end and B fades in at its start, with a crossfade in between
    const p = plan(pair(2 * S, { transitions: (a, b, t) => [
      makeTransition({ trackId: t, kind: 'crossfade', fromClipId: a, toClipId: b, durationUs: S }),
      makeTransition({ trackId: t, kind: 'fadeToBlack', fromClipId: a, toClipId: null, durationUs: 500_000 }),
      makeTransition({ trackId: t, kind: 'fadeFromBlack', fromClipId: null, toClipId: b, durationUs: 500_000 }),
    ] }));
    // Act
    const graph = p.segments[0]?.filterGraph ?? '';
    // Assert: each clip's own fade (15 frames) sits in its chain, the xfade joins the two chains
    expect(graph).toContain('fade=t=out:start_frame=75:nb_frames=14:color=black');
    expect(graph).toContain('fade=t=in:start_frame=0:nb_frames=14:color=black');
    expect(graph.indexOf('fade=t=in')).toBeLessThan(graph.indexOf('xfade='));
    expect(graph.indexOf('fade=t=out')).toBeLessThan(graph.indexOf('xfade='));
  });
});

/** The `-ss` text of clip-source-chain.ts for a time in microseconds (6 decimals). */
function usToSeek(us: number): string {
  return `${Math.floor(us / S)}.${String(us % S).padStart(6, '0')}`;
}
