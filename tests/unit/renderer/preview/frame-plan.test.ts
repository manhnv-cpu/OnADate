// Which clips the preview needs at time t: active ones, the next ones to preroll, and the 1 us edge tolerance (P05 ruling).
import { describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { frameToUs } from '@shared/time';
import { activeVideoAt, maxPoolElements, sourceTimeUs, wantedClips, PREROLL_US } from '../../../../src/renderer/preview-engine/frame-plan';
import { build } from './frame-plan-fixtures';

const buildIdx = (p: ProjectV1) => buildTimelineIndex(p);

describe('framePlan', () => {
  it('test_framePlan_sourceTime_is_sourceIn_plus_offset_into_the_clip', () => {
    // Arrange: clip starts at 2 s on the timeline and plays the source from 1.5 s
    const { clips } = build(['video'], [[0, 2_000_000, 1_500_000, 4_000_000]]);
    const clip = clips[0];
    if (!clip) throw new Error('fixture');
    // Act + Assert
    expect(sourceTimeUs(clip, 3_000_000)).toBe(2_500_000);
  });

  it('test_framePlan_sourceTime_is_clamped_inside_the_clip', () => {
    // Arrange
    const { clips } = build(['video'], [[0, 2_000_000, 1_500_000, 4_000_000]]);
    const clip = clips[0];
    if (!clip) throw new Error('fixture');
    // Act + Assert: a tolerance look-ahead can put t a few us before the start; the end is exclusive
    expect(sourceTimeUs(clip, 1_999_998)).toBe(1_500_000);
    expect(sourceTimeUs(clip, 9_000_000)).toBe(5_499_999);
  });

  it('test_framePlan_clip_starting_1us_after_a_grid_frame_owns_that_frame', () => {
    // Arrange: P05 ruling, an edge-stuck start can sit 1 us off the 30 fps grid. A is one odd frame (33 334 us), B follows it.
    const { idx, clips } = build(['video'], [[0, 0, 0, 33_334], [0, 33_334, 0, 100_000]]);
    const [a, b] = clips;
    // Act: the playhead snapped to frame 1 is 33 333 us, 1 us before B starts
    const atFrame0 = activeVideoAt(idx, frameToUs(0, 30))[0]?.clips.map((c) => c.id);
    const atFrame1 = activeVideoAt(idx, frameToUs(1, 30))[0]?.clips.map((c) => c.id);
    // Assert
    expect(atFrame0).toEqual([a?.id]);
    expect(atFrame1).toEqual([b?.id]);
  });

  it('test_framePlan_no_gap_at_a_cut_between_touching_clips_around_an_odd_frame', () => {
    // Arrange: 33 334 us odd-frame clip, B touching it, and a second pair with a 1 us hole between them
    const touching = build(['video'], [[0, 0, 0, 33_334], [0, 33_334, 0, 100_000]]);
    const hole = build(['video'], [[0, 0, 0, 33_334], [0, 33_335, 0, 100_000]]);
    // Act + Assert: every microsecond around the cut has a clip to show (no black flash)
    for (const scene of [touching, hole]) {
      for (let t = 33_320; t <= 33_350; t += 1) expect(activeVideoAt(scene.idx, t).length, `t=${t}`).toBe(1);
    }
  });

  it('test_framePlan_activeVideoAt_keeps_track_order_and_skips_hidden_tracks', () => {
    // Arrange: V1 low, V2 high but hidden, V3 higher
    const scene = build(['video', 'video', 'video'], [[0, 0, 0, 1_000_000], [1, 0, 0, 1_000_000], [2, 0, 0, 1_000_000]]);
    const hidden = scene.tracks[1];
    const hiddenProject = { ...scene.project, tracks: scene.project.tracks.map((t) => (t.id === hidden?.id ? { ...t, hidden: true } : t)) };
    // Act
    const all = activeVideoAt(scene.idx, 500_000).map((l) => l.trackId);
    const withHidden = activeVideoAt(buildIdx(hiddenProject), 500_000).map((l) => l.trackId);
    // Assert
    expect(all).toEqual(scene.tracks.map((t) => t.id));
    expect(withHidden).toEqual([scene.tracks[0]?.id, scene.tracks[2]?.id]);
  });

  it('test_framePlan_wantedClips_prerolls_next_clip_only_within_1s_of_its_start', () => {
    // Arrange: A 0-4 s, B 4-8 s on the same track
    const { idx, derived, clips } = build(['video'], [[0, 0, 0, 4_000_000], [0, 4_000_000, 0, 4_000_000]]);
    const [a, b] = clips;
    // Act
    const early = wantedClips(idx, derived, 4_000_000 - PREROLL_US - 1);
    const late = wantedClips(idx, derived, 4_000_000 - PREROLL_US);
    // Assert
    expect(early.map((w) => [w.clip.id, w.state])).toEqual([[a?.id, 'active']]);
    expect(late.map((w) => [w.clip.id, w.state])).toEqual([[a?.id, 'active'], [b?.id, 'upcoming']]);
  });

  it('test_framePlan_wantedClips_never_returns_a_url_that_is_not_beto_media', () => {
    // Arrange: a derived entry pointing at a remote and at a file URL (a hostile or corrupt cache answer)
    const { idx, assetId } = build(['video'], [[0, 0, 0, 1_000_000]]);
    // Act + Assert
    for (const proxyUrl of ['https://evil.example/x.mp4', 'file:///etc/passwd', 'blob:abc', '']) {
      expect(wantedClips(idx, new Map([[assetId, { proxyUrl }]]), 100_000), proxyUrl).toEqual([]);
    }
    expect(wantedClips(idx, new Map(), 100_000)).toEqual([]);
  });

  it('test_framePlan_wantedClips_flags_visual_and_audible_like_activeItemsAt', () => {
    // Arrange: a video clip with audio disabled, a video clip with audio, an audio-track clip
    const scene = build(['video', 'video', 'audio'], [[0, 0, 0, 1_000_000], [1, 0, 0, 1_000_000], [2, 0, 0, 1_000_000]]);
    const silent = scene.clips[0];
    const project = { ...scene.project, clips: scene.project.clips.map((c) => (c.id === silent?.id ? { ...c, audioEnabled: false } : c)) };
    const idx = buildIdx(project);
    // Act
    const wanted = wantedClips(idx, scene.derived, 500_000);
    // Assert
    const byClip = new Map(wanted.map((w) => [w.clip.id, w]));
    expect(byClip.get(silent?.id ?? '')).toMatchObject({ visual: true, audible: false });
    expect(byClip.get(scene.clips[1]?.id ?? '')).toMatchObject({ visual: true, audible: true });
    expect(byClip.get(scene.clips[2]?.id ?? '')).toMatchObject({ visual: false, audible: true });
  });

  it('test_framePlan_maxPoolElements_is_two_per_video_track_plus_one_per_audio_track', () => {
    // Arrange
    const { project } = build(['video', 'video', 'audio', 'audio', 'audio'], []);
    // Act + Assert
    expect(maxPoolElements(project)).toBe(2 * 2 + 3);
  });
});
