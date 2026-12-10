// The outline of a text picture (owner decision D2, 2026-11-28): `outlinePx` is pixels at a 1080-high frame, so the stroke drawn is
// outlinePx x frameHeight / 1080 in the preview (canvas size) and in the export (preset size) alike. The canvas is a recording fake.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextStyle } from '@shared/project/project-types';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';

vi.mock('../../../../src/renderer/text-rasterizer/font-registry', () => ({
  ensureFontsLoaded: async () => undefined,
  fontFor: () => ({ family: 'Be Vietnam Pro' }),
}));

const strokes: number[] = [];
class FakeCanvas {
  constructor(public width: number, public height: number) {}
  getContext() {
    const ctx = {
      font: '', textAlign: '', textBaseline: '', lineJoin: '', strokeStyle: '', fillStyle: '', lineWidth: 1,
      measureText: (s: string) => ({ width: s.length * 10, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 8 }),
      fillRect: () => undefined,
      fillText: () => undefined,
      strokeText: () => void strokes.push(ctx.lineWidth),
    };
    return ctx;
  }
}
beforeEach(() => {
  strokes.length = 0;
  vi.stubGlobal('OffscreenCanvas', FakeCanvas);
});
afterEach(() => vi.unstubAllGlobals());

const style = (outlinePx: number): TextStyle => ({ fontId: 'be-vietnam-pro', sizeRel: 0.08, color: '#FFFFFFFF', background: null, align: 'center', bold: true, outlinePx });

describe('rasterizeText outline', () => {
  it('test_rasterizeText_outline_stroke_is_outlinePx_at_1080_scaled_by_the_frame_height', async () => {
    // Arrange: outline 3 on the 1080p preset, the 720p preset, a 360 px high preview canvas and the 1920 high vertical preset
    const frames: [number, number][] = [[1920, 1080], [1280, 720], [640, 360], [1080, 1920]];
    // Act
    for (const [frameWidth, frameHeight] of frames) await rasterizeText({ text: 'Xin chào', style: style(3), frameWidth, frameHeight });
    // Assert: the stroke is centred on the glyph edge, so its width is twice the visible outline: 6 at 1080 (as before), 4, 2, 6 x 1920/1080
    expect(strokes).toEqual([6, 4, 2, (2 * 3 * 1920) / 1080]);
  });

  it('test_rasterizeText_zero_outline_draws_no_stroke', async () => {
    // Act
    const canvas = await rasterizeText({ text: 'Xin chào', style: style(0), frameWidth: 1920, frameHeight: 1080 });
    // Assert
    expect(canvas).not.toBeNull();
    expect(strokes).toEqual([]);
  });
});
