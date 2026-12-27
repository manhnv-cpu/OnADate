// T-111 phase 05 s4: the preview draws an image clip from ONE still of the picture, decoded by main at the project size
// (sourceUs 0, so every frame of the clip hits the same cache entry), with its own cache so a photo dump does not evict the
// paused video stills, and with a 2 s lookahead so the next picture is ready at the cut.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_LOOKAHEAD_US, IMAGE_STILL_CACHE_CAP, createImageStills, gateStillFetches, imageLookaheadAt, imageWantsAt } from '../../../../src/renderer/preview-engine/image-stills';
import { createStillFrames, STILL_CACHE_CAP } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { buildTimelineIndex } from '../../../../src/shared/project/timeline-index';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';
import { H, S, W, fetcher, imageAsset } from './image-stills-harness';

/** One video track: a video clip [0, 2 s), then image clips given as [startUs, durationUs] (sourceIn is garbage on purpose). */
function scene(images: [number, number][]) {
  const video = makeAsset();
  const pictures = images.map((_, i) => imageAsset(`img${i}`));
  const track = makeTrack('video', { order: 0 });
  const clips = [
    makeClip({ trackId: track.id, assetId: video.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2 * S }),
    ...images.map(([start, dur], i) => makeClip({ trackId: track.id, assetId: pictures[i]!.id, timelineStartUs: start, sourceInUs: 7 * S, sourceOutUs: 7 * S + dur })),
  ];
  const project = makeProject({ assets: [video, ...pictures], tracks: [track], clips, settings: { ...makeProject().settings, width: W, height: H } });
  return { project, idx: buildTimelineIndex(project), pictures, clips };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('imageStills', () => {
  it('test_imageStills_request_uses_sourceUs_0_and_project_size', () => {
    // Arrange: a 3 s picture at 4 s with a sourceIn of 7 s; ask 1.5 s into it (frame 45 of the clip)
    const { project, idx, pictures } = scene([[4 * S, 3 * S]]);
    // Act
    const wants = imageWantsAt(project, idx, 5_500_000, W, H);
    const none = imageWantsAt(project, idx, 1 * S, W, H); // the video clip is on screen: not an image want
    // Assert
    expect(wants).toHaveLength(1);
    expect(wants[0]?.req).toEqual({ asset: pictures[0], sourceUs: 0, fps: 30, width: W, height: H });
    expect(none).toEqual([]);
  });

  it('test_imageStills_second_frame_of_same_clip_hits_cache', async () => {
    // Arrange: the picture was fetched for the first frame of its clip
    const { project, idx } = scene([[0, 3 * S]]);
    const f = fetcher();
    const stills = createImageStills({ fetch: f.fetch });
    const first = imageWantsAt(project, idx, 0, W, H);
    stills.follow(first, [], () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await f.answer(0);
    // Act: another frame of the same clip, 1 s later
    const second = imageWantsAt(project, idx, 1 * S, W, H);
    const hit = stills.get(second[0]!.req);
    stills.follow(second, [], () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    // Assert
    expect(hit).toBe(f.made[0]);
    expect(f.fetch).toHaveBeenCalledTimes(1);
  });

  it('test_imageStills_lookahead_fetches_clips_starting_within_2s', async () => {
    // Arrange: A on screen at 2 s; B starts at 3.5 s (1.5 s ahead); C starts at 9 s (far)
    const { project, idx, pictures } = scene([[0, 3 * S], [3_500_000, 2 * S], [9 * S, 2 * S]]);
    const t = 2 * S;
    const f = fetcher();
    const stills = createImageStills({ fetch: f.fetch });
    const ahead = imageLookaheadAt(project, idx, t, W, H);
    // Act: the current picture first, then (once it is cached) the lookahead
    stills.follow(imageWantsAt(project, idx, t, W, H), ahead, () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await f.answer(0);
    stills.follow(imageWantsAt(project, idx, t, W, H), ahead, () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await f.answer(1);
    // Assert
    expect(IMAGE_LOOKAHEAD_US).toBe(2 * S);
    expect(ahead.map((r) => r.asset.id)).toEqual([pictures[1]!.id]);
    expect(f.calls.map((r) => r.asset.id)).toEqual([pictures[0]!.id, pictures[1]!.id]);
    expect(f.calls.every((r) => r.sourceUs === 0 && r.width === W && r.height === H)).toBe(true);
  });

  it('test_imageStills_cache_separate_from_video_stills', async () => {
    // Arrange: a video-still cache (cap 4) and an image cache (cap 6), each over its own fetch
    const v = fetcher();
    const i = fetcher();
    const video = createStillFrames({ fetch: v.fetch, debounceMs: 0, cap: STILL_CACHE_CAP });
    const images = createImageStills({ fetch: i.fetch });
    const videoAsset = makeAsset();
    const vreqs = [0, 1, 2, 3].map((n): StillRequest => ({ asset: videoAsset, sourceUs: n * S, fps: 30, width: W, height: H }));
    const ireqs = Array.from({ length: IMAGE_STILL_CACHE_CAP + 1 }, (_, n): StillRequest => ({ asset: imageAsset(`p${n}`), sourceUs: 0, fps: 30, width: W, height: H }));
    // Act: fill the video cache, then pour 7 pictures into the image cache one after another
    const filled = video.ensure(vreqs);
    for (let n = 0; n < 4; n++) await v.answer(n);
    await filled;
    for (const [n, r] of ireqs.entries()) {
      const done = images.ensure([r]);
      await i.answer(n);
      await done;
    }
    // Assert: no video still was evicted; the image cache holds 6 of the 7 (the oldest is gone)
    expect(vreqs.every((r) => video.get(r) !== undefined)).toBe(true);
    expect(v.fetch).toHaveBeenCalledTimes(4);
    expect(i.fetch).toHaveBeenCalledTimes(IMAGE_STILL_CACHE_CAP + 1);
    expect(ireqs.filter((r) => images.get(r) !== undefined)).toHaveLength(IMAGE_STILL_CACHE_CAP);
    expect(images.get(ireqs[0]!)).toBeUndefined();
  });

  it('test_imageStills_fetch_waits_for_video_fetch_in_flight_because_main_cancels_the_older_one', async () => {
    // Arrange: main runs one ffmpeg and cancels it when a newer request arrives, so a picture and a video still must not overlap
    const f = fetcher();
    const gate = gateStillFetches(f.fetch);
    const videoReq: StillRequest = { asset: makeAsset(), sourceUs: S, fps: 30, width: W, height: H };
    const imageReq: StillRequest = { asset: imageAsset('g'), sourceUs: 0, fps: 30, width: W, height: H };
    // Act: the video still is in flight, then the picture is asked for
    const v = gate.video(videoReq);
    const p = gate.image(imageReq);
    await vi.advanceTimersByTimeAsync(0);
    const startedWhileVideoRuns = f.fetch.mock.calls.length;
    await f.answer(0);
    await v;
    await vi.advanceTimersByTimeAsync(0);
    // Assert: the picture reached main only after the video still answered
    expect(startedWhileVideoRuns).toBe(1);
    expect(f.fetch).toHaveBeenCalledTimes(2);
    await f.answer(1);
    await expect(p).resolves.toBeDefined();
  });
});
