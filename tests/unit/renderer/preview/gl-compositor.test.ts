// Compositor bookkeeping with a stub WebGL context: which frames are uploaded, which textures are freed, and what happens on
// context loss. (H1/M5 of the code review: a recycled <video> showed the previous clip's picture; GPU objects were never freed.)
import { describe, expect, it } from 'vitest';
import { createGlCompositor } from '../../../../src/renderer/preview-engine/gl-compositor';
import type { GlHooks, GlLayer } from '../../../../src/renderer/preview-engine/gl-compositor';
import type { OverlayBitmap } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { createFakeCanvas, createFakeGl } from './fake-gl';

const video = (): HTMLVideoElement => ({ videoWidth: 1280, videoHeight: 720 }) as HTMLVideoElement;
const layer = (el: HTMLVideoElement, frameId: number, contentUs = frameId * 33_333, clipId = `clip-${frameId}`): GlLayer => ({ clipId, el, frameId, contentUs, opacity: 1, blackMix: 0, bcs: [0, 1, 1] });
const bitmap = (w = 100, h = 50): OverlayBitmap => ({ bitmap: { width: w, height: h, close: () => undefined } as ImageBitmap, x: 0, y: 0, width: w, height: h });
const noHooks = (): GlHooks & { events: string[] } => {
  const events: string[] = [];
  return { events, onLost: () => void events.push('lost'), onRestored: () => void events.push('restored'), onRestoreFailed: () => void events.push('restoreFailed') };
};

function setup(contexts = 1) {
  const fakes = Array.from({ length: contexts }, () => createFakeGl());
  const canvas = createFakeCanvas(fakes.map((f) => f.gl));
  const hooks = noHooks();
  const gl = createGlCompositor(canvas, hooks);
  return { fake: fakes[0] ?? createFakeGl(), fakes, canvas, hooks, gl };
}

describe('glCompositor', () => {
  it('test_glCompositor_same_element_and_same_frameId_uploads_once', () => {
    // Arrange
    const { fake, gl } = setup();
    const el = video();
    // Act: the decoder presented nothing new between the two draws
    const first = gl.render([layer(el, 1)], []);
    const second = gl.render([layer(el, 1)], []);
    // Assert
    expect([first.uploaded, second.uploaded]).toEqual([1, 0]);
    expect(fake.uploads()).toBe(1);
  });

  it('test_glCompositor_render_reports_clip_id_and_content_time_of_each_uploaded_layer_only', () => {
    // Arrange: two layers; the second one has nothing new
    const { gl } = setup();
    const a = video();
    const b = video();
    gl.render([layer(a, 1, 1_000_000, 'a'), layer(b, 1, 2_000_000, 'b')], []);
    // Act
    const result = gl.render([layer(a, 2, 1_033_333, 'a'), layer(b, 1, 2_000_000, 'b')], []);
    // Assert
    expect(result).toEqual({ uploaded: 1, fresh: [{ clipId: 'a', contentUs: 1_033_333 }] });
  });

  it('test_glCompositor_recycled_element_uploads_again_after_releaseTexture', () => {
    // Arrange: clip A drew frame 1 from this element; the pool then handed the element to clip C, whose first frame is also "1"
    const { fake, gl } = setup();
    const el = video();
    gl.render([layer(el, 1)], []);
    // Act
    gl.releaseTexture(el);
    const uploaded = gl.render([layer(el, 1)], []).uploaded;
    // Assert: the new clip's picture reached the GPU instead of the old texture being drawn
    expect(uploaded).toBe(1);
    expect(fake.uploads()).toBe(2);
  });

  it('test_glCompositor_releaseTexture_deletes_the_gpu_texture_once', () => {
    // Arrange
    const { fake, gl } = setup();
    const el = video();
    gl.render([layer(el, 1)], []);
    // Act
    gl.releaseTexture(el);
    gl.releaseTexture(el);
    // Assert
    expect(fake.count('deleteTexture')).toBe(1);
  });

  it('test_glCompositor_dispose_deletes_every_texture_and_program_but_leaves_the_context_alive', () => {
    // Arrange: two video textures and one overlay texture
    const { fake, canvas, gl } = setup();
    gl.render([layer(video(), 1), layer(video(), 1)], [bitmap()]);
    // Act
    gl.dispose();
    // Assert: GPU objects are freed, the canvas' context is NOT lost (the canvas may be reused, R-1)
    expect(fake.count('deleteTexture')).toBe(3);
    expect(fake.count('deleteProgram')).toBe(1);
    expect(fake.count('loseContext')).toBe(0);
    expect(canvas.listenerCount()).toBe(0);
  });

  it('test_glCompositor_a_new_compositor_on_the_same_canvas_after_dispose_draws', () => {
    // Arrange: React StrictMode mounts the effect, cleans up and mounts again on the same canvas; the canvas hands out the same context
    const fake = createFakeGl();
    const canvas = createFakeCanvas([fake.gl]);
    createGlCompositor(canvas, noHooks()).dispose();
    // Act
    const second = createGlCompositor(canvas, noHooks());
    const uploaded = second.render([layer(video(), 1)], []).uploaded;
    // Assert: a live program, a texture uploaded, no error
    expect(uploaded).toBe(1);
    expect(second.errorCount()).toBe(0);
    expect(fake.isLostByDispose()).toBe(false);
  });

  it('test_glCompositor_overlay_textures_are_capped_and_the_evicted_ones_deleted', () => {
    // Arrange + Act: 12 different overlay bitmaps drawn one after the other (a new text every frame)
    const { fake, gl } = setup();
    for (let i = 0; i < 12; i++) gl.render([], [bitmap()]);
    // Assert: at most 8 stay alive on the GPU
    expect(fake.count('createTexture') - fake.count('deleteTexture')).toBeLessThanOrEqual(8);
    expect(fake.count('deleteTexture')).toBe(4);
  });

  it('test_glCompositor_closed_overlay_bitmap_is_skipped_not_uploaded', () => {
    // Arrange: a bitmap its producer already closed has no size
    const { fake, gl } = setup();
    // Act
    gl.render([], [bitmap(0, 0)]);
    // Assert
    expect(fake.uploads()).toBe(0);
    expect(gl.errorCount()).toBe(0);
  });

  it('test_glCompositor_context_loss_stops_drawing_and_restore_rebuilds_and_reports', () => {
    // Arrange: a second context is handed out when the first one is restored
    const { fakes, canvas, hooks, gl } = setup(2);
    const el = video();
    gl.render([layer(el, 1)], []);
    // Act
    canvas.fire('webglcontextlost');
    const lostDraw = (): unknown => gl.render([layer(el, 2)], []);
    const whileLost = { lost: gl.isLost(), throws: (() => { try { lostDraw(); return false; } catch { return true; } })() };
    canvas.fire('webglcontextrestored');
    const after = gl.render([layer(el, 1)], []).uploaded;
    // Assert: nothing was drawn while lost; after restore the program is rebuilt and the same frame id uploads again
    expect(whileLost).toEqual({ lost: true, throws: true });
    expect(gl.isLost()).toBe(false);
    expect(canvas.contextRequests()).toBe(2);
    expect(hooks.events).toEqual(['lost', 'restored']);
    expect(after).toBe(1);
    expect(fakes[1]?.uploads()).toBe(1);
  });

  it('test_glCompositor_restore_that_fails_stays_lost_reports_and_does_not_throw', () => {
    // Arrange: the browser gives no context on restore
    const fake = createFakeGl();
    const canvas = createFakeCanvas([fake.gl, null]);
    const hooks = noHooks();
    const gl = createGlCompositor(canvas, hooks);
    canvas.fire('webglcontextlost');
    // Act + Assert: the event handler must not throw into the browser
    expect(() => canvas.fire('webglcontextrestored')).not.toThrow();
    expect(gl.isLost()).toBe(true);
    expect(gl.errorCount()).toBe(1);
    expect(hooks.events).toEqual(['lost', 'restoreFailed']);
  });

  it('test_glCompositor_layer_with_still_draws_full_frame_quad_from_still_texture', () => {
    // Arrange: a still layer (no <video> at all) on a 1920x1080 canvas
    const { fake, gl } = setup();
    const still = bitmap(1920, 1080).bitmap;
    const stillLayer: GlLayer = { clipId: 'c', still, frameId: 0, contentUs: 0, opacity: 1, blackMix: 0, bcs: [0, 1, 1] };
    // Act
    const result = gl.render([stillLayer], []);
    // Assert: the bitmap itself went to the GPU (not premultiplied), then ONE full-frame kind-0 quad: rect 0,0,W,H
    const uploads = fake.calls.filter((c) => c.name === 'texImage2D');
    expect(uploads).toHaveLength(1);
    expect(uploads[0]?.args.at(-1)).toBe(still);
    const premultiply = fake.calls.filter((c) => c.name === 'pixelStorei').at(-1);
    expect(premultiply?.args[1]).toBe(false);
    const rects = fake.calls.filter((c) => c.name === 'uniform4f');
    expect(rects.at(-1)?.args.slice(1)).toEqual([0, 0, 1920, 1080]);
    expect(fake.calls.filter((c) => c.name === 'uniform1i').at(-1)?.args[1]).toBe(0);
    expect(fake.count('drawArrays')).toBe(1);
    // Assert: a still is not a decoder frame: the statistics hear nothing about it
    expect(result).toEqual({ uploaded: 1, fresh: [] });
  });

  it('test_glCompositor_same_still_drawn_twice_uploads_once', () => {
    // Arrange
    const { fake, gl } = setup();
    const still = bitmap(1920, 1080).bitmap;
    const stillLayer: GlLayer = { clipId: 'c', still, frameId: 0, contentUs: 0, opacity: 1, blackMix: 0, bcs: [0, 1, 1] };
    // Act
    gl.render([stillLayer], []);
    gl.render([stillLayer], []);
    // Assert
    expect(fake.uploads()).toBe(1);
  });
});
