import { describe, expect, it } from 'vitest';
import { buildTrackViews, TRACK_HEIGHT_PX } from '../../../../src/renderer/features/timeline/timeline-view-model';
import { makeFixture } from './timeline-fixtures';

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
});
