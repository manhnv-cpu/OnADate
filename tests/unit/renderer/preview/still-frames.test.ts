// The renderer-side cache and scheduler of the preview's still frames (phase 09a): fetch after a pause (debounce), once per
// picture, never while playing, and the cap that keeps at most a few 8 MB bitmaps alive.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { makeAsset } from '../../../support/project-builder';

const asset = makeAsset();
const req = (sourceUs: number, width = 1920, height = 1080): StillRequest => ({ asset, sourceUs, fps: 30, width, height });
const bitmap = () => ({ width: 1920, height: 1080, close: vi.fn() }) as ImageBitmap & { close: ReturnType<typeof vi.fn> };

function setup(o: { cap?: number } = {}) {
  const made: (ImageBitmap & { close: ReturnType<typeof vi.fn> })[] = [];
  const pending: { req: StillRequest; resolve(): void; reject(): void }[] = [];
  const fetch = vi.fn(
    (r: StillRequest) =>
      new Promise<ImageBitmap>((resolve, reject) => {
        const b = bitmap();
        made.push(b);
        pending.push({ req: r, resolve: () => resolve(b), reject: () => reject(new Error('main said no')) });
      }),
  );
  const stills = createStillFrames({ fetch, debounceMs: 200, cap: o.cap ?? 4 });
  const flush = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
  };
  return { stills, fetch, made, pending, flush };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('stillFrames', () => {
  it('test_stillFrames_scrub_within_debounce_fetches_once', async () => {
    // Arrange
    const { stills, fetch, pending, flush } = setup();
    const ready = vi.fn();
    // Act: three positions 100 ms apart, then the user stops
    stills.want([req(1_000_000)], ready);
    await vi.advanceTimersByTimeAsync(100);
    stills.want([req(2_000_000)], ready);
    await vi.advanceTimersByTimeAsync(100);
    stills.want([req(3_000_000)], ready);
    await vi.advanceTimersByTimeAsync(199);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    pending[0]?.resolve();
    await flush();
    // Assert: only where the user stopped was decoded
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0].sourceUs).toBe(3_000_000);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(stills.get(req(3_000_000))).toBeDefined();
  });

  it('test_stillFrames_cache_hit_does_not_fetch', async () => {
    // Arrange: one picture already decoded
    const { stills, fetch, pending, flush } = setup();
    stills.want([req(1_000_000)], () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    pending[0]?.resolve();
    await flush();
    const ready = vi.fn();
    // Act: the same picture is wanted again
    stills.want([req(1_000_000)], ready);
    await vi.advanceTimersByTimeAsync(1_000);
    // Assert: served from the cache, nothing fetched, nobody told to redraw (the caller already has it)
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ready).not.toHaveBeenCalled();
  });

  it('test_stillFrames_play_cancels_pending_and_ignores_late_result', async () => {
    // Arrange: one request waiting in the debounce, one decode in flight
    const { stills, fetch, made, pending, flush } = setup();
    const ready = vi.fn();
    stills.want([req(1_000_000)], ready);
    await vi.advanceTimersByTimeAsync(200);
    stills.want([req(2_000_000)], ready); // waiting in the debounce
    // Act: the user presses play
    stills.cancel();
    await vi.advanceTimersByTimeAsync(1_000);
    pending[0]?.resolve(); // the decode that was already running answers late
    await flush();
    // Assert: the waiting one never fetched, the late picture was closed and not kept, nobody was told
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
    expect(stills.get(req(1_000_000))).toBeUndefined();
    expect(ready).not.toHaveBeenCalled();
  });

  it('test_stillFrames_over_cap_evicts_and_closes_bitmap', async () => {
    // Arrange: room for 2
    const { stills, made, pending, flush } = setup({ cap: 2 });
    // Act: three different pictures, one after the other
    for (const [i, us] of [1_000_000, 2_000_000, 3_000_000].entries()) {
      stills.want([req(us)], () => undefined);
      await vi.advanceTimersByTimeAsync(200);
      pending[i]?.resolve();
      await flush();
    }
    // Assert: the oldest was closed and forgotten, the two newest are kept
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
    expect(made[1]?.close).not.toHaveBeenCalled();
    expect(stills.get(req(1_000_000))).toBeUndefined();
    expect(stills.get(req(2_000_000))).toBe(made[1]);
    expect(stills.get(req(3_000_000))).toBe(made[2]);
  });

  it('test_stillFrames_failed_fetch_is_counted_and_caches_nothing', async () => {
    // Arrange
    const { stills, pending, flush } = setup();
    const ready = vi.fn();
    stills.want([req(1_000_000)], ready);
    await vi.advanceTimersByTimeAsync(200);
    // Act
    pending[0]?.reject();
    await flush();
    // Assert: no picture, no redraw request, one error on the debug counter
    expect(stills.errors()).toBe(1);
    expect(stills.get(req(1_000_000))).toBeUndefined();
    expect(ready).not.toHaveBeenCalled();
  });

  it('test_stillFrames_ensure_fetches_missing_pictures_one_at_a_time_without_debounce', async () => {
    // Arrange: a capture of two layers needs both pictures; main runs one ffmpeg at a time and a new request cancels the old
    const { stills, fetch, pending, flush } = setup();
    // Act
    const done = stills.ensure([req(1_000_000), req(2_000_000)]);
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    pending[0]?.resolve();
    await flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    pending[1]?.resolve();
    await done;
    // Assert
    expect(stills.get(req(1_000_000))).toBeDefined();
    expect(stills.get(req(2_000_000))).toBeDefined();
  });

  it('test_stillFrames_ensure_rejects_when_a_picture_cannot_be_decoded', async () => {
    // Arrange
    const { stills, pending, flush } = setup();
    const done = stills.ensure([req(1_000_000)]);
    const outcome = done.then(() => 'resolved', () => 'rejected');
    await flush();
    // Act
    pending[0]?.reject();
    // Assert
    expect(await outcome).toBe('rejected');
    expect(stills.errors()).toBe(1);
  });
});
