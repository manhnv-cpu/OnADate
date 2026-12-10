import { describe, expect, it } from 'vitest';
import { buildTrackViews, HEADER_WIDTH_PX, TRACK_HEIGHT_PX } from '../../../../src/renderer/features/timeline/timeline-view-model';
import { makeClip, makeTransition } from '../../../support/project-builder';
import { makeFixture } from './timeline-fixtures';

const US = 1_000_000;

describe('timeline view model', () => {
  it('test_viewModel_tracks_grouped_video_audio_text_subtitle_each_by_order', () => {
    const { project, v1, v2, a1, t1, s1 } = makeFixture();
    const scrambled = { ...project, tracks: [s1, a1, { ...v2, order: 0 }, t1, { ...v1, order: 5 }] };
    expect(buildTrackViews(scrambled).map((v) => v.track.id)).toEqual([v2.id, v1.id, a1.id, t1.id, s1.id]);
  });

  it('test_viewModel_items_have_labels_and_sorted_by_start', () => {
    const { project, v1, clipA, clipB, clipC, overlay, cue } = makeFixture();
    const views = buildTrackViews({ ...project, clips: [clipC, clipA, clipB] });
    const video = views.find((v) => v.track.id === v1.id)!;
    expect(video.items.map((i) => i.ref.id)).toEqual([clipA.id, clipB.id, clipC.id]);
    expect(video.items[0]).toMatchObject({ assetId: clipA.assetId, sourceInUs: 0, label: `${clipA.assetId}.mp4`, startUs: 0, endUs: 4_000_000 });
    expect(views.flatMap((v) => v.items).find((i) => i.ref.id === overlay.id)?.label).toBe(overlay.text);
    expect(views.flatMap((v) => v.items).find((i) => i.ref.id === cue.id)?.label).toBe(cue.text);
  });

  it('test_viewModel_track_height_per_kind_is_positive', () => {
    for (const kind of ['video', 'audio', 'text', 'subtitle'] as const) expect(TRACK_HEIGHT_PX[kind]).toBeGreaterThan(20);
  });

  it('test_timelineViewModel_header_width_is_160px', () => {
    // Arrange / Act: the track header holds three 24 px flag icons (14b); e2e drag helpers and the playhead offset read this constant
    const width = HEADER_WIDTH_PX;
    // Assert
    expect(width).toBe(160);
  });
});

describe('timeline view model: fade and crossfade fields (P14f, UI-09)', () => {
  const viewOf = (views: ReturnType<typeof buildTrackViews>, id: string) => views.flatMap((v) => v.items).find((i) => i.ref.id === id)!;

  it('test_viewModel_video_clip_with_fade_from_black_has_videoFadeInUs', () => {
    // Arrange: A fades in from black over 1 s, nothing else
    const { project, v1, clipA, clipB } = makeFixture();
    const fade = makeTransition({ trackId: v1.id, kind: 'fadeFromBlack', toClipId: clipA.id, durationUs: US });
    // Act
    const views = buildTrackViews({ ...project, transitions: [fade] });
    // Assert: only A, only the in side; the other fields stay absent (not 0)
    expect(viewOf(views, clipA.id).videoFadeInUs).toBe(US);
    expect(viewOf(views, clipA.id).videoFadeOutUs).toBeUndefined();
    expect(viewOf(views, clipB.id).videoFadeInUs).toBeUndefined();
  });

  it('test_viewModel_crossfade_in_force_sets_crossfadeIn_on_next_clip_only', () => {
    // Arrange: A 0-4 s, B 3-7 s overlap by exactly the 1 s crossfade
    const { project, v1, clipA, clipB, clipC } = makeFixture();
    const moved = { ...clipB, timelineStartUs: 3 * US };
    const xf = makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: US });
    // Act
    const views = buildTrackViews({ ...project, clips: [clipA, moved, clipC], transitions: [xf] });
    // Assert
    expect(viewOf(views, clipB.id).crossfadeIn).toEqual({ fromClipId: clipA.id, durationUs: US });
    expect(viewOf(views, clipA.id).crossfadeIn).toBeUndefined();
    expect(viewOf(views, clipC.id).crossfadeIn).toBeUndefined();
  });

  it('test_viewModel_stale_crossfade_sets_no_crossfadeIn', () => {
    // Arrange: A 0-4 s and B 4-8 s do not overlap, so the 1 s record is stale (D5)
    const { project, v1, clipA, clipB } = makeFixture();
    const xf = makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: US });
    // Act
    const views = buildTrackViews({ ...project, transitions: [xf] });
    // Assert
    expect(viewOf(views, clipB.id).crossfadeIn).toBeUndefined();
  });

  it('test_viewModel_audio_track_clip_carries_audio_fades_and_video_clip_does_not', () => {
    // Arrange: an audio clip with fades and a video clip whose own fade fields are set (they belong to sound, which a video clip does not draw)
    const { project, a1, audioAsset, clipA } = makeFixture();
    const audioClip = makeClip({ trackId: a1.id, assetId: audioAsset.id, fadeInUs: 2 * US, fadeOutUs: US });
    const videoClip = { ...clipA, fadeInUs: 2 * US, fadeOutUs: US };
    // Act
    const views = buildTrackViews({ ...project, clips: [videoClip, audioClip] });
    // Assert
    expect(viewOf(views, audioClip.id)).toMatchObject({ audioFadeInUs: 2 * US, audioFadeOutUs: US });
    const video = viewOf(views, clipA.id);
    expect(video.audioFadeInUs).toBeUndefined();
    expect(video.audioFadeOutUs).toBeUndefined();
  });

  it('test_viewModel_audio_clip_with_zero_fade_in_has_no_audioFadeInUs', () => {
    // Arrange: an audio clip with fadeInUs 0 and a real fade out (the field must be absent, not 0: a 0 px ramp would be drawn)
    const { project, a1, audioAsset } = makeFixture();
    const audioClip = makeClip({ trackId: a1.id, assetId: audioAsset.id, fadeInUs: 0, fadeOutUs: US });
    // Act
    const views = buildTrackViews({ ...project, clips: [audioClip] });
    // Assert
    const view = viewOf(views, audioClip.id);
    expect('audioFadeInUs' in view).toBe(false);
    expect(view.audioFadeOutUs).toBe(US);
  });

  it('test_viewModel_crossfade_record_on_audio_track_sets_no_crossfadeIn', () => {
    // Arrange: two audio clips overlapping by exactly a 1 s crossfade record (the store only allows these on video tracks, the marker must not appear)
    const { project, a1, audioAsset } = makeFixture();
    const first = makeClip({ trackId: a1.id, assetId: audioAsset.id, timelineStartUs: 0, sourceOutUs: 4 * US });
    const second = makeClip({ trackId: a1.id, assetId: audioAsset.id, timelineStartUs: 3 * US, sourceOutUs: 4 * US });
    const xf = makeTransition({ trackId: a1.id, kind: 'crossfade', fromClipId: first.id, toClipId: second.id, durationUs: US });
    // Act
    const views = buildTrackViews({ ...project, clips: [first, second], transitions: [xf] });
    // Assert
    expect(viewOf(views, second.id).crossfadeIn).toBeUndefined();
  });
});
