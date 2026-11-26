import { describe, expect, it } from 'vitest';
import { activeItemsAt, buildTimelineIndex, clipDurationUs, timelineDurationUs } from '@shared/project/timeline-index';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../support/project-builder';

describe('timelineIndex', () => {
  it('test_timelineIndex_clipDurationUs_is_source_out_minus_in', () => {
    const clip = makeClip({ trackId: 't', assetId: 'a', sourceInUs: 1_000_000, sourceOutUs: 3_500_000 });
    expect(clipDurationUs(clip)).toBe(2_500_000);
  });

  it('test_timelineIndex_activeItemsAt_returns_video_bottom_to_top', () => {
    // Arrange: the higher `order` is drawn on top, so it must come last
    const asset = makeAsset();
    const top = makeTrack('video', { order: 1 });
    const bottom = makeTrack('video', { order: 0 });
    const topClip = makeClip({ trackId: top.id, assetId: asset.id });
    const bottomClip = makeClip({ trackId: bottom.id, assetId: asset.id });
    const idx = buildTimelineIndex(makeProject({ assets: [asset], tracks: [top, bottom], clips: [topClip, bottomClip] }));
    // Act
    const active = activeItemsAt(idx, 1_000_000);
    // Assert
    expect(active.video.map((v) => v.trackId)).toEqual([bottom.id, top.id]);
    expect(active.video[0]?.clips.map((c) => c.id)).toEqual([bottomClip.id]);
  });

  it('test_timelineIndex_activeItemsAt_interval_is_start_inclusive_end_exclusive', () => {
    const asset = makeAsset();
    const track = makeTrack('video');
    const clip = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 1_000_000, sourceOutUs: 2_000_000 });
    const idx = buildTimelineIndex(makeProject({ assets: [asset], tracks: [track], clips: [clip] }));
    const at = (t: number) => activeItemsAt(idx, t).video.length;
    expect([at(999_999), at(1_000_000), at(2_999_999), at(3_000_000)]).toEqual([0, 1, 1, 0]);
  });

  it('test_timelineIndex_activeItemsAt_crossfade_returns_both_clips_in_time_order', () => {
    // Arrange: a 0-4 s, b 3-7 s (1 s crossfade)
    const asset = makeAsset();
    const track = makeTrack('video');
    const a = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 0 });
    const b = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 3_000_000 });
    const xf = makeTransition({ trackId: track.id, fromClipId: a.id, toClipId: b.id, durationUs: 1_000_000 });
    const idx = buildTimelineIndex(makeProject({ assets: [asset], tracks: [track], clips: [a, b], transitions: [xf] }));
    // Act
    const mid = activeItemsAt(idx, 3_500_000);
    // Assert
    expect(mid.video[0]?.clips.map((c) => c.id)).toEqual([a.id, b.id]);
    expect(activeItemsAt(idx, 4_000_000).video[0]?.clips.map((c) => c.id)).toEqual([b.id]);
  });

  it('test_timelineIndex_activeItemsAt_hidden_video_track_is_skipped', () => {
    const asset = makeAsset();
    const track = makeTrack('video', { hidden: true });
    const clip = makeClip({ trackId: track.id, assetId: asset.id });
    const idx = buildTimelineIndex(makeProject({ assets: [asset], tracks: [track], clips: [clip] }));
    expect(activeItemsAt(idx, 0).video).toEqual([]);
  });

  it('test_timelineIndex_activeItemsAt_audio_includes_audio_tracks_and_video_clips_with_sound_unless_muted', () => {
    // Arrange
    const asset = makeAsset();
    const music = makeAsset({ kind: 'audio' });
    const video = makeTrack('video');
    const mutedVideo = makeTrack('video', { muted: true });
    const audio = makeTrack('audio');
    const mutedAudio = makeTrack('audio', { muted: true });
    const v = makeClip({ trackId: video.id, assetId: asset.id });
    const silent = makeClip({ trackId: video.id, assetId: asset.id, timelineStartUs: 5_000_000, audioEnabled: false });
    const vMuted = makeClip({ trackId: mutedVideo.id, assetId: asset.id });
    const m = makeClip({ trackId: audio.id, assetId: music.id });
    const mMuted = makeClip({ trackId: mutedAudio.id, assetId: music.id });
    const idx = buildTimelineIndex(makeProject({ assets: [asset, music], tracks: [video, mutedVideo, audio, mutedAudio], clips: [v, silent, vMuted, m, mMuted] }));
    // Act
    const ids = activeItemsAt(idx, 1_000_000).audio.map((c) => c.id).sort();
    // Assert
    expect(ids).toEqual([v.id, m.id].sort());
    expect(activeItemsAt(idx, 6_000_000).audio.map((c) => c.id)).toEqual([]);
  });

  it('test_timelineIndex_activeItemsAt_returns_text_overlays_and_subtitle_cue', () => {
    const text = makeTrack('text');
    const sub = makeTrack('subtitle');
    const overlay = makeTextOverlay({ trackId: text.id, timelineStartUs: 1_000_000, durationUs: 1_000_000 });
    const early = makeCue({ trackId: sub.id, startUs: 0, endUs: 1_000_000 });
    const late = makeCue({ trackId: sub.id, startUs: 1_000_000, endUs: 2_000_000 });
    const idx = buildTimelineIndex(makeProject({ tracks: [text, sub], textOverlays: [overlay], subtitleCues: [late, early] }));
    expect(activeItemsAt(idx, 500_000)).toMatchObject({ text: [], subtitle: { id: early.id } });
    expect(activeItemsAt(idx, 1_500_000)).toMatchObject({ text: [{ id: overlay.id }], subtitle: { id: late.id } });
    expect(activeItemsAt(idx, 2_000_000).subtitle).toBeNull();
  });

  it('test_timelineIndex_duration_ignores_longer_music', () => {
    // Arrange: video 4 s, music 10 s (FR-019: music longer than the picture is cut)
    const asset = makeAsset();
    const music = makeAsset({ kind: 'audio' });
    const video = makeTrack('video');
    const audio = makeTrack('audio');
    const v = makeClip({ trackId: video.id, assetId: asset.id, sourceOutUs: 4_000_000 });
    const m = makeClip({ trackId: audio.id, assetId: music.id, sourceOutUs: 10_000_000 });
    // Act + Assert
    expect(timelineDurationUs(makeProject({ assets: [asset, music], tracks: [video, audio], clips: [v, m] }))).toBe(4_000_000);
  });

  it('test_timelineIndex_duration_counts_text_and_cues_beyond_last_video', () => {
    const asset = makeAsset();
    const video = makeTrack('video');
    const text = makeTrack('text');
    const sub = makeTrack('subtitle');
    const v = makeClip({ trackId: video.id, assetId: asset.id, sourceOutUs: 4_000_000 });
    const o = makeTextOverlay({ trackId: text.id, timelineStartUs: 3_000_000, durationUs: 2_000_000 });
    const c = makeCue({ trackId: sub.id, startUs: 5_000_000, endUs: 6_000_000 });
    expect(timelineDurationUs(makeProject({ assets: [asset], tracks: [video, text, sub], clips: [v], textOverlays: [o], subtitleCues: [c] }))).toBe(6_000_000);
  });

  it('test_timelineIndex_duration_audio_only_project_uses_audio_end', () => {
    const music = makeAsset({ kind: 'audio' });
    const audio = makeTrack('audio');
    const m = makeClip({ trackId: audio.id, assetId: music.id, timelineStartUs: 1_000_000, sourceOutUs: 5_000_000 });
    expect(timelineDurationUs(makeProject({ assets: [music], tracks: [audio], clips: [m] }))).toBe(6_000_000);
  });

  it('test_timelineIndex_duration_empty_project_is_zero', () => {
    expect(timelineDurationUs(makeProject())).toBe(0);
  });

  it('test_timelineIndex_build_200_clips_does_linearithmic_work_not_quadratic', () => {
    // Arrange: 200 back-to-back 1 s clips; every read of timelineStartUs is counted, so the check is deterministic
    // (no wall clock). A quadratic build would need ~40000 reads; n log n needs a few thousand.
    const asset = makeAsset();
    const track = makeTrack('video');
    let reads = 0;
    const clips = Array.from({ length: 200 }, (_, i) => {
      const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 1_000_000 });
      Object.defineProperty(clip, 'timelineStartUs', { get: () => (reads += 1, i * 1_000_000), enumerable: true });
      return clip;
    });
    const project = makeProject({ assets: [asset], tracks: [track], clips });
    // Act
    const idx = buildTimelineIndex(project);
    // Assert
    expect(reads).toBeLessThan(200 * 40);
    expect(activeItemsAt(idx, 150_500_000).video[0]?.clips).toHaveLength(1);
  });
});
