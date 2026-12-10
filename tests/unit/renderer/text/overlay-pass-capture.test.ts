// captureOverlayBitmapsAt (phase 10b, D2): a capture's bitmaps are its own, never shared with the preview cache, and a failure leaves
// none open. `rasterize-text` is replaced; the picture it returns is as wide as the text is long + 100.
import { describe, expect, it, vi } from 'vitest';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { captureOverlayBitmapsAt, overlayBitmapsAt } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { rasterCache } from '../../../../src/renderer/text-rasterizer/raster-cache';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { FRAME, S, useFakeBitmaps, withText } from './overlay-pass-harness';

vi.mock('../../../../src/renderer/text-rasterizer/rasterize-text', () => ({
  rasterizeText: vi.fn(async (i: { text: string }) => ({ width: 100 + i.text.length, height: 20 })),
}));

const fakes = useFakeBitmaps();

describe('captureOverlayBitmapsAt', () => {
  it('test_captureOverlayBitmaps_are_the_callers_own_and_not_shared_with_the_preview_cache', async () => {
    // Arrange: the preview already drew this text
    const { project, idx } = withText([['abc', 0, 2 * S]]);
    const [shown] = await overlayBitmapsAt(project, idx, 0, FRAME);
    // Act: a capture asks for the same text at the same size
    const captured = await captureOverlayBitmapsAt(project, idx, 0, FRAME);
    // Assert: a different bitmap; closing it (as capture does in `finally`) leaves the preview's alone
    expect(captured).toHaveLength(1);
    expect(captured[0]?.bitmap).not.toBe(shown?.bitmap);
    captured.forEach((o) => o.bitmap.close());
    expect(shown?.bitmap.width).toBe(103);
    // And evicting everything from the preview cache does not touch a capture's bitmap
    const again = await captureOverlayBitmapsAt(project, idx, 0, FRAME);
    rasterCache.clear();
    expect(again[0]?.bitmap.width).toBe(103);
  });

  it('test_captureOverlayBitmaps_same_pictures_and_positions_as_the_preview_pass', async () => {
    // Arrange
    const text = makeTrack('text', { order: 0 });
    const sub = makeTrack('subtitle', { order: 1 });
    const project = makeProject({ tracks: [text, sub], textOverlays: [makeTextOverlay({ trackId: text.id, text: 'hello' })], subtitleCues: [makeCue({ trackId: sub.id, text: 'cue' })] });
    const idx = buildTimelineIndex(project);
    // Act
    const preview = await overlayBitmapsAt(project, idx, 1 * S, FRAME);
    const capture = await captureOverlayBitmapsAt(project, idx, 1 * S, FRAME);
    // Assert
    expect(capture.map(({ x, y, width, height }) => ({ x, y, width, height }))).toEqual(preview.map(({ x, y, width, height }) => ({ x, y, width, height })));
  });

  it('test_captureOverlayBitmaps_failure_closes_the_bitmaps_already_made', async () => {
    // Arrange: two texts on screen, the second one cannot be drawn
    const { project, idx } = withText([['one', 0, 2 * S], ['two', 0, 2 * S]]);
    vi.mocked(rasterizeText).mockImplementationOnce(async () => ({ width: 5, height: 5 }) as OffscreenCanvas).mockRejectedValueOnce(new Error('font'));
    // Act + Assert: the capture fails (an export must not lose a layer silently) and leaves no open bitmap behind
    await expect(captureOverlayBitmapsAt(project, idx, 0, FRAME)).rejects.toThrow();
    expect(fakes.made).toHaveLength(1);
    expect(fakes.made[0]?.close).toHaveBeenCalledTimes(1);
  });
});
