// T-111 phase 05 fix round 1 (review M2): the limits of the picture lookahead and the two branches of `follow`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_LOOKAHEAD_US, createImageStills, imageLookaheadAt, imageWantsAt } from '../../../../src/renderer/preview-engine/image-stills';
import { EDGE_TOLERANCE_US } from '../../../../src/renderer/preview-engine/frame-plan';
import { makeTrack } from '../../../support/project-builder';
import { H, S, W, fetcher, imageAsset, makeClip, projectOf } from './image-stills-harness';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Pictures on V1 (visible), each its own asset: [startUs, durationUs]. */
function pictures(spans: [number, number][], hiddenSpans: [number, number][] = []) {
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2', hidden: true });
  const assets = [...spans, ...hiddenSpans].map((_, i) => imageAsset(`p${i}`));
  const onV1 = spans.map(([start, dur], i) => makeClip({ trackId: v1.id, assetId: assets[i]!.id, timelineStartUs: start, sourceInUs: 0, sourceOutUs: dur }));
  const onV2 = hiddenSpans.map(([start, dur], i) => makeClip({ trackId: v2.id, assetId: assets[spans.length + i]!.id, timelineStartUs: start, sourceInUs: 0, sourceOutUs: dur }));
  return { ...projectOf(assets, [v1, v2], [...onV1, ...onV2]), assets };
}

describe('imageLookaheadAt', () => {
  it('test_imageLookahead_four_pictures_in_the_window_gives_the_nearest_three', () => {
    // Arrange: four pictures start within 2 s of t = 0 (the one on screen is not part of the lookahead)
    const { project, idx, assets } = pictures([[0, 100_000], [300_000, 100_000], [600_000, 100_000], [900_000, 100_000], [1_200_000, 100_000]]);
    // Act
    const ahead = imageLookaheadAt(project, idx, 100_000, W, H);
    // Assert: capped at 3, nearest first
    expect(ahead.map((r) => r.asset.id)).toEqual([assets[1]!.id, assets[2]!.id, assets[3]!.id]);
  });

  it('test_imageLookahead_picture_on_a_hidden_track_is_not_fetched', () => {
    // Arrange: V2 is hidden: its picture is never drawn
    const { project, idx, assets } = pictures([[1 * S, 1 * S]], [[1_500_000, 1 * S]]);
    // Act
    const ahead = imageLookaheadAt(project, idx, 0, W, H);
    // Assert
    expect(ahead.map((r) => r.asset.id)).toEqual([assets[0]!.id]);
  });

  it('test_imageLookahead_clip_already_on_screen_or_inside_the_edge_tolerance_is_not_ahead', () => {
    // Arrange: starts at t (on screen), t + 1 us (the edge tolerance makes it the one on screen), t + tolerance + 1 us (really ahead), t + 2 s (last in the window), t + 2 s + 1 us (outside)
    const t = 5 * S;
    const { project, idx, assets } = pictures([[t, 10_000], [t + 1, 10_000], [t + EDGE_TOLERANCE_US + 1, 10_000], [t + IMAGE_LOOKAHEAD_US, 10_000], [t + IMAGE_LOOKAHEAD_US + 1, 10_000]]);
    // Act
    const ahead = imageLookaheadAt(project, idx, t, W, H);
    // Assert
    expect(ahead.map((r) => r.asset.id)).toEqual([assets[2]!.id, assets[3]!.id]);
  });
});

describe('imageStills follow', () => {
  it('test_imageStills_follow_reports_ready_after_the_picture_on_screen_before_the_lookahead_decodes', async () => {
    // Arrange: A on screen (not cached), B ahead
    const { project, idx, assets } = pictures([[0, 2 * S], [2 * S, 2 * S]]);
    const f = fetcher();
    const stills = createImageStills({ fetch: f.fetch });
    const onReady = vi.fn();
    const current = imageWantsAt(project, idx, 1 * S, W, H);
    const ahead = imageLookaheadAt(project, idx, 1 * S, W, H);
    // Act
    stills.follow(current, ahead, onReady);
    await vi.advanceTimersByTimeAsync(0);
    await f.answer(0);
    // Assert: A was fetched alone, and the redraw was asked for NOW, not after B
    expect(ahead).toHaveLength(1);
    expect(f.calls.map((r) => r.asset.id)).toEqual([assets[0]!.id]);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('test_imageStills_follow_starts_the_lookahead_once_the_picture_on_screen_is_cached', async () => {
    // Arrange: A cached
    const { project, idx, assets } = pictures([[0, 2 * S], [2 * S, 2 * S]]);
    const f = fetcher();
    const stills = createImageStills({ fetch: f.fetch });
    const current = imageWantsAt(project, idx, 1 * S, W, H);
    const ahead = imageLookaheadAt(project, idx, 1 * S, W, H);
    stills.follow(current, ahead, () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await f.answer(0);
    // Act: the redraw
    stills.follow(current, ahead, () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    // Assert: B is on its way
    expect(f.calls.map((r) => r.asset.id)).toEqual([assets[0]!.id, assets[1]!.id]);
  });
});
