import { describe, expect, it } from 'vitest';
import { DEFAULT_SEGMENT_RULE, planSegments } from '@shared/export-compiler/segment-plan';
import type { SegmentWindow } from '@shared/export-compiler/segment-plan';
import type { ProjectV1 } from '@shared/project/project-types';
import type { Fps } from '@shared/time';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../../support/project-builder';

const S = 1_000_000;
/** One video clip covering [0, seconds). Extra items are added by the caller. */
function base(seconds: number, fps: Fps = 30): { project: ProjectV1; v: ReturnType<typeof makeTrack>; asset: ReturnType<typeof makeAsset> } {
  const v = makeTrack('video');
  const asset = makeAsset();
  const clip = makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: seconds * S });
  const project = makeProject({ settings: { aspect: '16:9', width: 1920, height: 1080, fps, sampleRate: 48000 }, assets: [asset], tracks: [v], clips: [clip] });
  return { project, v, asset };
}
const cuts = (w: SegmentWindow[]): number[] => w.slice(1).map((x) => x.startF);

describe('planSegments', () => {
  it('test_planSegments_timeline_le_30s_returns_one_segment', () => {
    // Arrange + Act
    const w = planSegments(base(30).project, 30);
    // Assert
    expect(w).toEqual([{ index: 0, startF: 0, endF: 900, startUs: 0, endUs: 30 * S }]);
  });

  it('test_planSegments_empty_project_returns_no_segment', () => {
    expect(planSegments(makeProject(), 30)).toEqual([]);
  });

  it('test_planSegments_5min_empty_items_cuts_every_25s_on_frame_grid', () => {
    // Arrange + Act
    const w = planSegments(base(300).project, 30);
    // Assert: 12 segments, boundaries at 750 * k frames
    expect(w).toHaveLength(12);
    expect(cuts(w)).toEqual(Array.from({ length: 11 }, (_, k) => 750 * (k + 1)));
    expect(w.at(-1)?.endF).toBe(9000);
  });

  it('test_planSegments_segments_contiguous_cover_all_frames', () => {
    // Arrange + Act
    const w = planSegments(base(137).project, 30);
    // Assert
    expect(w[0]?.startF).toBe(0);
    expect(w.at(-1)?.endF).toBe(137 * 30);
    w.forEach((x, i) => {
      expect(x.index).toBe(i);
      expect(x.endF).toBeGreaterThan(x.startF);
      if (i > 0) expect(x.startF).toBe(w[i - 1]?.endF);
    });
  });

  it('test_planSegments_text_overlay_over_25s_moves_cut_outside_overlay', () => {
    // Arrange: overlay 20 s .. 27 s; 25 s is inside, the nearest allowed frame in [20, 30] s is its end (27 s)
    const { project, v } = base(60);
    const t = makeTrack('text', { order: 1 });
    project.tracks.push(t);
    project.textOverlays.push(makeTextOverlay({ trackId: t.id, timelineStartUs: 20 * S, durationUs: 7 * S }));
    void v;
    // Act
    const w = planSegments(project, 30);
    // Assert
    expect(w[0]?.endF).toBe(27 * 30);
  });

  it('test_planSegments_subtitle_cue_never_contains_cut', () => {
    // Arrange: cue 24 s .. 26 s straddles the 25 s target; the two edges are equally near, a tie takes the smaller
    const { project } = base(90);
    const t = makeTrack('subtitle', { order: 1 });
    project.tracks.push(t);
    project.subtitleCues.push(makeCue({ trackId: t.id, startUs: 24 * S, endUs: 26 * S }));
    // Act
    const w = planSegments(project, 30);
    // Assert
    expect(w[0]?.endF).toBe(24 * 30);
    for (const c of cuts(w)) expect(c <= 720 || c >= 780).toBe(true);
  });

  it('test_planSegments_transition_zone_never_contains_cut', () => {
    // Arrange: A 0..25 s, B 25..60 s on the same track, crossfade 2 s: zone (23 s, 27 s)
    const v = makeTrack('video');
    const asset = makeAsset();
    const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 25 * S });
    const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 25 * S, sourceOutUs: 35 * S });
    const project = makeProject({ assets: [asset], tracks: [v], clips: [a, b], transitions: [makeTransition({ trackId: v.id, fromClipId: a.id, toClipId: b.id, durationUs: 2 * S })] });
    // Act
    const w = planSegments(project, 30);
    // Assert: edge 23 s allowed, nothing strictly inside (690, 810)
    expect(w[0]?.endF).toBe(23 * 30);
    for (const c of cuts(w)) expect(c <= 690 || c >= 810).toBe(true);
  });

  it('test_planSegments_clip_fade_window_never_contains_cut', () => {
    // Arrange: clip A 0..26 s with a 3 s fade-out (zone 23..26 s), B after it
    const v = makeTrack('video');
    const asset = makeAsset();
    const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 26 * S, fadeOutUs: 3 * S });
    const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 26 * S, sourceOutUs: 34 * S });
    const project = makeProject({ assets: [asset], tracks: [v], clips: [a, b] });
    // Act
    const w = planSegments(project, 30);
    // Assert: 26 s (the zone end, 780) is nearer to 25 s than 23 s
    expect(w[0]?.endF).toBe(26 * 30);
    for (const c of cuts(w)) expect(c <= 690 || c >= 780).toBe(true);
  });

  it('test_planSegments_cut_at_overlay_end_allowed', () => {
    // Arrange: overlay 20 s .. 25 s ends exactly on the target
    const { project } = base(60);
    const t = makeTrack('text', { order: 1 });
    project.tracks.push(t);
    project.textOverlays.push(makeTextOverlay({ trackId: t.id, timelineStartUs: 20 * S, durationUs: 5 * S }));
    // Act
    const w = planSegments(project, 30);
    // Assert
    expect(w[0]?.endF).toBe(750);
  });

  it('test_planSegments_overlay_longer_than_30s_extends_segment_past_max', () => {
    // Arrange: overlay 10 s .. 100 s covers every candidate in [20, 30] s
    const { project } = base(300);
    const t = makeTrack('text', { order: 1 });
    project.tracks.push(t);
    project.textOverlays.push(makeTextOverlay({ trackId: t.id, timelineStartUs: 10 * S, durationUs: 90 * S }));
    // Act
    const w = planSegments(project, 30);
    // Assert: first valid frame after 30 s is the overlay end (100 s)
    expect(w[0]?.endF).toBe(100 * 30);
    expect(w.at(-1)?.endF).toBe(9000);
  });

  it('test_planSegments_overlay_to_the_end_without_valid_cut_returns_one_segment', () => {
    // Arrange: overlay 5 s .. 100 s on a 100 s timeline: no cut exists
    const { project } = base(100);
    const t = makeTrack('text', { order: 1 });
    project.tracks.push(t);
    project.textOverlays.push(makeTextOverlay({ trackId: t.id, timelineStartUs: 5 * S, durationUs: 95 * S }));
    // Act + Assert
    expect(planSegments(project, 30)).toHaveLength(1);
  });

  it('test_planSegments_60fps_cuts_on_60fps_grid', () => {
    // Arrange + Act
    const w = planSegments(base(60, 60).project, 60);
    // Assert: 25 s = 1500 frames at 60 fps; 35 s remain after the first cut (> 30 s), so a second cut follows
    expect(cuts(w)).toEqual([1500, 3000]);
    expect(w.at(-1)?.endF).toBe(3600);
  });

  it('test_planSegments_custom_rule_uses_its_limits', () => {
    // Arrange + Act: {2 s, 1 s, 3 s} on a 7 s timeline
    const w = planSegments(base(7).project, 30, { targetUs: 2 * S, minUs: 1 * S, maxUs: 3 * S });
    // Assert
    expect(cuts(w)).toEqual([60, 120]);
    expect(DEFAULT_SEGMENT_RULE).toEqual({ targetUs: 25 * S, minUs: 20 * S, maxUs: 30 * S });
  });
});
