// The scheduling rules of the preview's still frames (phase 09a review M5, Low 2): what a redraw may and may not restart, what ensure
// does to a waiting want, and that a decode that failed is not retried at the same position. Cache rules: still-frames-cache.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, req, setup } from './still-frames-harness';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('stillFrames what a redraw may restart', () => {
  it('test_stillFrames_redraw_of_the_same_position_inside_the_debounce_does_not_restart_the_wait', async () => {
    // Arrange: the engine redraws the same position (a resize, a refresh) 150 ms into the 200 ms wait
    const { stills, fetch } = setup();
    const first = vi.fn();
    const second = vi.fn();
    stills.want([req(S)], first);
    await vi.advanceTimersByTimeAsync(150);
    // Act
    stills.want([req(S)], second);
    await vi.advanceTimersByTimeAsync(50);
    // Assert: the decode starts 200 ms after the FIRST want, not 200 ms after the redraw
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('test_stillFrames_redraw_while_the_decode_runs_keeps_it_and_tells_the_newest_caller', async () => {
    // Arrange: the decode is in flight
    const { stills, fetch, made, answer } = setup();
    const first = vi.fn();
    const second = vi.fn();
    stills.want([req(S)], first);
    await vi.advanceTimersByTimeAsync(200);
    // Act: the same position is drawn again, then the decode answers
    stills.want([req(S)], second);
    await vi.advanceTimersByTimeAsync(1_000);
    await answer(0);
    // Assert: one decode, its picture kept, and the caller that asked last is the one told to redraw
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(made[0]?.close).not.toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('test_stillFrames_want_while_a_capture_is_decoding_fetches_nothing', async () => {
    // Arrange: a capture (ensure) is waiting for its picture
    const { stills, fetch, answer } = setup();
    const done = stills.ensure([req(1 * S)]);
    await vi.advanceTimersByTimeAsync(0);
    // Act: the screen asks for another position meanwhile
    const ready = vi.fn();
    stills.want([req(2 * S)], ready);
    await vi.advanceTimersByTimeAsync(1_000);
    // Assert: main runs one ffmpeg at a time, the capture owns it
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ready).not.toHaveBeenCalled();
    await answer(0);
    await done;
  });

  it('test_stillFrames_ensure_replaces_a_waiting_want_so_the_picture_is_fetched_once', async () => {
    // Arrange: a want for the picture is in its debounce when a capture asks for the same picture
    const { stills, fetch, answer } = setup();
    const ready = vi.fn();
    stills.want([req(S)], ready);
    const done = stills.ensure([req(S)]);
    await vi.advanceTimersByTimeAsync(0);
    await answer(0);
    await done;
    // Act: the debounce runs out
    await vi.advanceTimersByTimeAsync(1_000);
    // Assert: the want never fires, there is one decode and nobody is told to redraw twice
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ready).not.toHaveBeenCalled();
  });
});

describe('stillFrames a failed decode', () => {
  it('test_stillFrames_failed_decode_is_not_retried_by_a_redraw_of_the_same_position_but_is_after_play', async () => {
    // Arrange: the decode of the parked position failed once
    const { stills, fetch, pending, settle } = setup();
    stills.want([req(S)], () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    pending[0]?.reject();
    await settle();
    // Act 1: the engine redraws the same position (resize, refresh)
    stills.want([req(S)], () => undefined);
    await vi.advanceTimersByTimeAsync(1_000);
    // Assert 1: no retry loop; the proxy stays and the user retries by moving the playhead
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(stills.errors()).toBe(1);
    // Act 2: the user plays and parks on the same position again
    stills.cancel();
    stills.want([req(S)], () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    // Assert 2
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
