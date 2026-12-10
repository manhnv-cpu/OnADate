// Review M4, the race the stub overlay pass hides today: once phase 10 rasterises text for real, `overlayBitmapsAt` takes a while. A capture
// that awaited it AFTER its pictures were ready could find them evicted and closed by the next capture's decodes (cap 2 here, three layers):
// the PNG would silently lack layers. The overlay pass is slowed here to what phase 10 will do.
import { describe, expect, it, vi } from 'vitest';
import { S, real, setup } from './capture-harness';

// both entry points are slowed (the capture takes its own bitmaps through `captureOverlayBitmapsAt`)
vi.mock('../../../../src/renderer/preview-engine/passes/overlay-pass', () => {
  const slowNone = async (): Promise<never[]> => {
    await new Promise((resolve) => setTimeout(resolve, 5)); // rasterising text takes real time
    return [];
  };
  return { overlayBitmapsAt: slowNone, captureOverlayBitmapsAt: slowNone };
});

describe('frameRenderer overlapping captures', () => {
  it('test_frameRenderer_overlapping_captures_with_more_pictures_than_the_cache_hold_keep_every_layer', async () => {
    // Arrange: cap 2, three layers per capture, the second capture starts before the first one has drawn
    const clips: [number, number, number, number][] = [[0, 0, 0, 5 * S], [1, 0, 1 * S, 5 * S], [2, 0, 2 * S, 5 * S]];
    const { renderer, captures } = setup({ clipSpecs: clips, tracks: ['video', 'video', 'video'], stills: real(2) });
    // Act
    const results = await Promise.allSettled([renderer.capture(1 * S, 1920, 1080), renderer.capture(2 * S, 1920, 1080)]);
    // Assert: both PNGs were drawn from three live pictures (a hole would show as a missing or closed bitmap)
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(captures.map((c) => c.stillWidths)).toEqual([[1920, 1920, 1920], [1920, 1920, 1920]]);
  });
});
