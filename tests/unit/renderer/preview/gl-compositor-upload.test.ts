// The two upload rules of the compositor that no other test pinned (phase 09a review Low 3, review-lessons T2/T5): an upload that throws
// is counted and skips its layer, and overlay bitmaps (straight-alpha text) are uploaded premultiplied while picture layers are not.
import { describe, expect, it } from 'vitest';
import { createGlCompositor } from '../../../../src/renderer/preview-engine/gl-compositor';
import type { GlLayer } from '../../../../src/renderer/preview-engine/gl-compositor';
import type { OverlayBitmap } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { createFakeCanvas, createFakeGl } from './fake-gl';

const video = (): HTMLVideoElement => ({ videoWidth: 1280, videoHeight: 720 }) as HTMLVideoElement;
const layer = (el: HTMLVideoElement, frameId: number): GlLayer => ({ clipId: `clip-${frameId}`, el, frameId, contentUs: frameId * 33_333, opacity: 1, blackMix: 0, bcs: [0, 1, 1] });
const overlay = (): OverlayBitmap => ({ bitmap: { width: 100, height: 50, close: () => undefined } as ImageBitmap, x: 0, y: 0, width: 100, height: 50 });
const hooks = { onLost: () => undefined, onRestored: () => undefined, onRestoreFailed: () => undefined };

/** Same fake context, but texImage2D throws like a tainted video (SecurityError) when `failUploads` is true. */
function setup(failUploads: boolean) {
  const fake = createFakeGl();
  const gl = new Proxy(fake.gl, {
    get: (target, prop: string | symbol): unknown => {
      if (failUploads && prop === 'texImage2D') {
        return () => {
          throw new Error('SecurityError');
        };
      }
      return Reflect.get(target, prop) as unknown;
    },
  });
  return { fake, compositor: createGlCompositor(createFakeCanvas([gl]), hooks) };
}
/** The `premultiply` flag of every pixelStorei(UNPACK_PREMULTIPLY_ALPHA_WEBGL, flag) call, in order. */
const premultiplyFlags = (fake: ReturnType<typeof createFakeGl>): unknown[] =>
  fake.calls.filter((c) => c.name === 'pixelStorei' && c.args[0] === fake.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL).map((c) => c.args[1]);

describe('glCompositor upload rules', () => {
  it('test_glCompositor_upload_that_throws_is_counted_and_skips_the_layer', () => {
    // Arrange: the browser refuses to upload this element
    const { fake, compositor } = setup(true);
    // Act
    const result = compositor.render([layer(video(), 1)], []);
    // Assert: no throw out of render, one error counted, nothing reported as fresh, and no quad drawn from an empty texture
    expect(result).toEqual({ uploaded: 0, fresh: [] });
    expect(compositor.errorCount()).toBe(1);
    expect(fake.count('drawArrays')).toBe(0);
  });

  it('test_glCompositor_upload_that_works_counts_no_error', () => {
    // Arrange
    const { fake, compositor } = setup(false);
    // Act
    const result = compositor.render([layer(video(), 1)], []);
    // Assert: the control for the test above
    expect(result.uploaded).toBe(1);
    expect(compositor.errorCount()).toBe(0);
    expect(fake.count('drawArrays')).toBe(1);
  });

  it('test_glCompositor_overlay_bitmap_is_uploaded_premultiplied_and_a_video_layer_is_not', () => {
    // Arrange
    const { fake, compositor } = setup(false);
    // Act
    compositor.render([layer(video(), 1)], []);
    const afterLayer = premultiplyFlags(fake);
    compositor.render([], [overlay()]);
    const afterOverlay = premultiplyFlags(fake);
    // Assert: layer first (false), then the overlay (true); text would get dark fringes without premultiplication
    expect(afterLayer).toEqual([false]);
    expect(afterOverlay).toEqual([false, true]);
  });
});
