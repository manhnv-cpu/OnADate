// T-111 phase 05 fix round 1 (review M1, M2): the gate that makes video stills and pictures take turns (main cancels a running decode for a
// newer request), in both directions, with a failing fetch, and with a lifecycle: a request that waited past a dispose never reaches main.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPreviewStills, gateStillFetches } from '../../../../src/renderer/preview-engine/image-stills';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { makeAsset } from '../../../support/project-builder';
import { H, S, W, fetcher, imageAsset, pictureReq } from './image-stills-harness';

const videoReq = (n = 1): StillRequest => ({ asset: makeAsset(), sourceUs: n * S, fps: 30, width: W, height: H });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('gateStillFetches', () => {
  it('test_gate_video_fetch_waits_for_picture_fetch_in_flight', async () => {
    // Arrange: the R1 scenario: a picture is decoding when the video still's debounce ends
    const f = fetcher();
    const gate = gateStillFetches(f.fetch);
    // Act
    const picture = gate.image(pictureReq(imageAsset('a')));
    const video = gate.video(videoReq());
    await vi.advanceTimersByTimeAsync(0);
    const whilePictureRuns = f.fetch.mock.calls.length;
    await f.answer(0);
    await picture;
    await vi.advanceTimersByTimeAsync(0);
    // Assert: the video still reached main only after the picture answered
    expect(whilePictureRuns).toBe(1);
    expect(f.fetch).toHaveBeenCalledTimes(2);
    await f.answer(1);
    await expect(video).resolves.toBeDefined();
  });

  it('test_gate_failed_fetch_releases_the_other_kind', async () => {
    // Arrange: a video fetch is in flight and a picture waits behind it
    const f = fetcher();
    const gate = gateStillFetches(f.fetch);
    const video = gate.video(videoReq());
    const rejected = expect(video).rejects.toThrow('main said no');
    const picture = gate.image(pictureReq(imageAsset('b')));
    await vi.advanceTimersByTimeAsync(0);
    // Act: main fails the video decode
    await f.fail(0);
    await rejected;
    await vi.advanceTimersByTimeAsync(0);
    // Assert: the picture started, it did not wait for ever
    expect(f.fetch).toHaveBeenCalledTimes(2);
    await f.answer(1);
    await expect(picture).resolves.toBeDefined();
  });

  it('test_gate_request_queued_before_dispose_never_calls_fetch', async () => {
    // Arrange: a video decode is in flight, a picture request waits behind it, then the engine is disposed (project switch)
    const f = fetcher();
    const gate = gateStillFetches(f.fetch);
    const video = gate.video(videoReq());
    const picture = gate.image(pictureReq(imageAsset('c')));
    const refused = expect(picture).rejects.toThrow('PREVIEW_DISPOSED');
    await vi.advanceTimersByTimeAsync(0);
    // Act
    gate.dispose();
    await f.answer(0);
    await video;
    await vi.advanceTimersByTimeAsync(0);
    // Assert: the late request did not reach main (it would have cancelled the next engine's decode)
    await refused;
    expect(f.fetch).toHaveBeenCalledTimes(1);
  });

  it('test_gate_request_after_dispose_is_refused_without_a_fetch', async () => {
    // Arrange
    const f = fetcher();
    const gate = gateStillFetches(f.fetch);
    gate.dispose();
    // Act + Assert
    await expect(gate.video(videoReq())).rejects.toThrow('PREVIEW_DISPOSED');
    expect(f.fetch).not.toHaveBeenCalled();
  });
});

describe('createPreviewStills', () => {
  it('test_previewStills_dispose_closes_both_caches_and_drops_queued_requests', async () => {
    // Arrange: one picture and one video still cached, then a picture request queued behind a video decode
    const f = fetcher();
    const caches = createPreviewStills(f.fetch);
    const picture = pictureReq(imageAsset('d'));
    const video = videoReq(2);
    const picturesReady = caches.images.ensure([picture]);
    await f.answer(0);
    await picturesReady;
    const videosReady = caches.stills.ensure([video]);
    await f.answer(1);
    await videosReady;
    const queuedVideo = caches.stills.ensure([videoReq(3)]);
    const rejectedVideo = expect(queuedVideo).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(0); // the video decode (3rd call) is in flight
    const queuedPicture = caches.images.ensure([pictureReq(imageAsset('e'))]);
    const rejectedPicture = expect(queuedPicture).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(0);
    const callsBefore = f.fetch.mock.calls.length;
    // Act
    caches.dispose();
    await f.answer(2);
    await Promise.allSettled([queuedVideo, queuedPicture]);
    await rejectedVideo;
    await rejectedPicture;
    // Assert: every cached bitmap was closed, and the request that waited did not reach main
    expect(f.made[0]?.close).toHaveBeenCalled(); // the picture
    expect(f.made[1]?.close).toHaveBeenCalled(); // the video still
    expect(callsBefore).toBe(3);
    expect(f.fetch).toHaveBeenCalledTimes(3);
  });
});
