// Capture and paused draws with a live proxy around (phase 09a, review M2 and M4): a capture NEVER falls back to the proxy picture
// (R-001) and never returns a PNG that silently lacks a layer; a paused draw still shows the proxy until the sharp frame is there.
import { describe, expect, it } from 'vitest';
import type { StillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import { S, bitmap, proxyEntry, real, setup, unused } from './capture-harness';

describe('frameRenderer capture with a proxy around', () => {
  // A clip that starts at 50 000 us (frame 1.5, which the export rounds to frame 2) is "active" at 49 998 us through the edge tolerance
  // although timeline frame 1 does not show it: stillRequestsAt gives it no still, because the export would not draw it either.
  const edge: [number, number, number, number][] = [[0, 50_000, 0, 5 * S]];

  it('test_frameRenderer_capture_never_draws_the_proxy_of_a_clip_without_a_still', async () => {
    // Arrange: the clip has a drawable proxy element and no still
    const { renderer, captures } = setup({ clipSpecs: edge, stills: real(4), proxies: true });
    renderer.sync(49_998, false);
    // Act
    await renderer.capture(49_998, 1920, 1080);
    // Assert: the layer is left out (as in the export), not drawn from the 720p proxy
    expect(captures).toHaveLength(1);
    expect(captures[0]?.layers).toEqual([]);
  });

  it('test_frameRenderer_paused_draw_without_a_still_yet_shows_the_proxy_picture', async () => {
    // Arrange: the same position, a paused draw (the still is not there yet)
    const { renderer, draws, built } = setup({ clipSpecs: [[0, 0, 0, 5 * S]], stills: real(4), proxies: true });
    renderer.sync(1 * S, false);
    // Act
    await renderer.draw(1 * S, new Map([[built.clips[0]?.id ?? '', proxyEntry(built.clips[0]?.id ?? '')]]));
    // Assert: capture is strict, the screen is not: the proxy fills in until the sharp frame arrives
    expect(draws[0]?.map((l) => [l.clipId, l.el !== undefined, l.still !== undefined])).toEqual([[built.clips[0]?.id, true, false]]);
  });
});

describe('frameRenderer capture completeness', () => {
  const three: [number, number, number, number][] = [[0, 0, 0, 5 * S], [1, 0, 1 * S, 5 * S], [2, 0, 2 * S, 5 * S]];
  const tracks: ('video' | 'audio')[] = ['video', 'video', 'video'];

  it('test_frameRenderer_capture_whose_picture_is_missing_after_ensure_throws_preview_still_failed', async () => {
    // Arrange: ensure says "all there" but the cache lost one picture (it was evicted by someone else's decode)
    const kept = bitmap();
    const stills: StillFrames = { get: (r) => (r.sourceUs === 0 ? kept : undefined), want: unused, ensure: async () => undefined, cancel: unused, errors: () => 0, dispose: unused };
    const { renderer, captures } = setup({ clipSpecs: three, tracks, stills: () => stills });
    // Act
    const outcome = renderer.capture(1 * S, 1920, 1080).then(() => 'captured', (e: Error) => e.message);
    // Assert: an error, not a PNG without two of its three layers (F1)
    expect(await outcome).toBe('PREVIEW_STILL_FAILED');
    expect(captures).toHaveLength(0);
  });
});

describe('frameRenderer capture ordering', () => {
  it('test_frameRenderer_capture_draws_in_the_same_task_as_the_missing_still_check', async () => {
    // Arrange: the cache loses its picture in the microtask right after `ensure` resolves, when a second capture's decode would store
    // and evict. Whatever the capture checked synchronously must be what it draws: a yield in between would draw without the layer.
    const kept = bitmap();
    let evicted = false;
    const stills: StillFrames = {
      get: () => (evicted ? undefined : kept),
      want: unused,
      ensure: () => {
        const settled = Promise.resolve();
        void settled.then(() => undefined).then(() => void (evicted = true)); // runs right after the capture's own continuation
        return settled;
      },
      cancel: unused, errors: () => 0, dispose: unused,
    };
    const { renderer, captures } = setup({ clipSpecs: [[0, 0, 0, 5 * S]], stills: () => stills });
    // Act
    await renderer.capture(1 * S, 1920, 1080);
    // Assert: the picture that passed the check is in the PNG
    expect(captures).toHaveLength(1);
    expect(captures[0]?.stillWidths).toEqual([1920]);
  });
});
