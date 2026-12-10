// The preview's overlay pass (phase 10b): which texts and cues show at a time, what is drawn once, where a picture goes, and when a
// bitmap is closed. `rasterize-text` is replaced (it needs a canvas); the picture it returns is as wide as the text is long + 100.
import { describe, expect, it, vi } from 'vitest';
import type { TextStyle } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { overlaySpansIn } from '@shared/text-overlay/overlay-spans';
import { overlayOriginPx, SUBTITLE_POSITION } from '@shared/text-overlay/overlay-geometry';
import { usToFrame } from '@shared/time';
import { overlayBitmapsAt } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { RASTER_CACHE_CAP } from '../../../../src/renderer/text-rasterizer/raster-cache';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { FRAME, S, useFakeBitmaps, widthsAt, withText } from './overlay-pass-harness';

vi.mock('../../../../src/renderer/text-rasterizer/rasterize-text', () => ({
  rasterizeText: vi.fn(async (i: { text: string }) => ({ width: 100 + i.text.length, height: 20 })),
}));

const fakes = useFakeBitmaps();

describe('overlayPass', () => {
  it('test_overlayPass_same_text_30_frames_rasterizes_once', async () => {
    // Arrange: one text on screen for 2 s
    const { project, idx } = withText([['Xin chào', 0, 2 * S]]);
    // Act: 30 consecutive frames
    for (let k = 0; k < 30; k++) await overlayBitmapsAt(project, idx, Math.round((k * S) / 30), FRAME);
    // Assert: drawn once, one bitmap made
    expect(rasterizeText).toHaveBeenCalledTimes(1);
    expect(createImageBitmap).toHaveBeenCalledTimes(1);
  });

  it('test_overlayPass_a_changed_text_style_or_frame_size_rasterizes_again', async () => {
    // Arrange + Act
    const a = withText([['abc', 0, S]]);
    await overlayBitmapsAt(a.project, a.idx, 0, FRAME);
    await overlayBitmapsAt(a.project, a.idx, 0, { width: 960, height: 540 }); // preview canvas resized
    const style: TextStyle = { ...(a.project.textOverlays[0]?.style as TextStyle), bold: true };
    const b = withText([['abc', 0, S]]);
    const edited = { ...b.project, textOverlays: b.project.textOverlays.map((o) => ({ ...o, style })) };
    await overlayBitmapsAt(edited, buildTimelineIndex(edited), 0, FRAME);
    const c = withText([['abd', 0, S]]);
    await overlayBitmapsAt(c.project, c.idx, 0, FRAME);
    // Assert: four different pictures
    expect(rasterizeText).toHaveBeenCalledTimes(4);
  });

  it('test_overlayPass_visibility_matches_overlaySpans_at_offgrid_edge', async () => {
    // Arrange: a cue and a text whose edges are off the 30 fps grid (1_140_000 us = frame 34.2, 2_010_000 us = frame 60.3)
    const text = makeTrack('text', { order: 0 });
    const sub = makeTrack('subtitle', { order: 1 });
    const project = makeProject({
      tracks: [text, sub],
      textOverlays: [makeTextOverlay({ trackId: text.id, text: 'tt', timelineStartUs: 1_140_000, durationUs: 870_000 })],
      subtitleCues: [makeCue({ trackId: sub.id, text: 'ccc', startUs: 1_140_000, endUs: 2_010_000 })],
    });
    const idx = buildTimelineIndex(project);
    // Act + Assert: at each time the pass shows exactly what the shared span function says for that frame (and so does the export)
    for (const t of [1_133_000, 1_134_000, 1_139_999, 1_140_000, 1_983_000, 1_999_999, 2_010_000, 2_010_001, 2_100_000]) {
      const k = usToFrame(t, 30);
      const expected = overlaySpansIn(idx, 30, k, k + 1, true).map((s) => (s.kind === 'textOverlay' ? 102 : 103));
      expect({ t, widths: (await overlayBitmapsAt(project, idx, t, FRAME)).map((o) => o.width) }).toEqual({ t, widths: expected });
    }
    // The rounding itself: frame 34 starts the text at 1_134_000 us (a plain `start <= t` would say no); 1_999_999 us is frame 60: gone
    expect(await widthsAt(project, 1_134_000)).toEqual([102, 103]);
    expect(await widthsAt(project, 1_999_999)).toEqual([]);
  });

  it('test_overlayPass_cue_shows_with_the_track_subtitle_style_at_the_fixed_position_and_text_at_its_own', async () => {
    // Arrange: a subtitle track with its own style; a text at the top left
    const style: TextStyle = { fontId: 'noto-serif', sizeRel: 0.07, color: '#FFFF00FF', background: null, align: 'left', bold: true, outlinePx: 1 };
    const text = makeTrack('text', { order: 0 });
    const sub = makeTrack('subtitle', { order: 1, subtitleStyle: style });
    const project = makeProject({
      tracks: [text, sub],
      textOverlays: [makeTextOverlay({ trackId: text.id, text: 'top', position: { x: 0.1, y: 0.2, anchor: 'topLeft' } })],
      subtitleCues: [makeCue({ trackId: sub.id, text: 'cue' })],
    });
    // Act
    const overlays = await overlayBitmapsAt(project, buildTimelineIndex(project), 1 * S, FRAME);
    // Assert: both pictures sit where the shared geometry says; the cue was drawn with the track's style at the frame's size
    const size = (n: number) => ({ width: 100 + n, height: 20 });
    expect(overlays.map((o) => [o.x, o.y])).toEqual([overlayOriginPx({ x: 0.1, y: 0.2, anchor: 'topLeft' }, size(3), FRAME), overlayOriginPx(SUBTITLE_POSITION, size(3), FRAME)].map((p) => [p.x, p.y]));
    expect(vi.mocked(rasterizeText).mock.calls.map(([i]) => [i.text, i.style.fontId, i.frameWidth, i.frameHeight])).toEqual([['top', 'be-vietnam-pro', 1920, 1080], ['cue', 'noto-serif', 1920, 1080]]);
  });

  it('test_overlayPass_hidden_track_and_blank_text_draw_nothing', async () => {
    // Arrange
    const t = makeTrack('text', { order: 0, hidden: true });
    const project = makeProject({ tracks: [t], textOverlays: [makeTextOverlay({ trackId: t.id, text: 'x' })] });
    // Act + Assert
    expect(await widthsAt(project, 1 * S)).toEqual([]);
    expect(await widthsAt(withText([['   ', 0, 2 * S]]).project, 1 * S)).toEqual([]);
    expect(rasterizeText).not.toHaveBeenCalled();
  });

  it('test_overlayPass_evicted_bitmap_is_closed', async () => {
    // Arrange: one more distinct text than the cache holds, each on screen at its own time
    const specs: [string, number, number][] = Array.from({ length: RASTER_CACHE_CAP + 1 }, (_, k) => [`t${k}`, k * S, (k + 1) * S]);
    const { project, idx } = withText(specs);
    // Act
    for (let k = 0; k <= RASTER_CACHE_CAP; k++) await overlayBitmapsAt(project, idx, k * S + 100, FRAME);
    // Assert: the oldest one was closed when the 33rd arrived, the others are still open
    expect(fakes.made).toHaveLength(RASTER_CACHE_CAP + 1);
    expect(fakes.made[0]?.close).toHaveBeenCalledTimes(1);
    expect(fakes.made.slice(1).every((b) => b.close.mock.calls.length === 0)).toBe(true);
  });

  it('test_overlayPass_a_text_drawn_again_stays_in_the_cache_longest', async () => {
    // Arrange: fill the cache, then touch the oldest, then add one more
    const specs: [string, number, number][] = Array.from({ length: RASTER_CACHE_CAP + 1 }, (_, k) => [`t${k}`, k * S, (k + 1) * S]);
    const { project, idx } = withText(specs);
    for (let k = 0; k < RASTER_CACHE_CAP; k++) await overlayBitmapsAt(project, idx, k * S + 100, FRAME);
    await overlayBitmapsAt(project, idx, 100, FRAME); // t0 used again
    // Act
    await overlayBitmapsAt(project, idx, RASTER_CACHE_CAP * S + 100, FRAME);
    // Assert: t1 (now the least recently used) was closed, t0 was not
    expect(fakes.made[0]?.close).not.toHaveBeenCalled();
    expect(fakes.made[1]?.close).toHaveBeenCalledTimes(1);
  });

  it('test_overlayPass_a_font_that_cannot_load_skips_the_text_instead_of_failing_the_frame', async () => {
    // Arrange: the rasterizer rejects (a bundled font did not load)
    vi.mocked(rasterizeText).mockRejectedValueOnce(new Error('font'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { project, idx } = withText([['abc', 0, 2 * S]]);
    // Act
    const first = await overlayBitmapsAt(project, idx, 0, FRAME);
    const second = await overlayBitmapsAt(project, idx, 1000, FRAME);
    // Assert: no picture for the failed one, the frame itself did not fail, a code (not the text) was reported, and the next frame retries
    expect(first).toEqual([]);
    expect(second).toHaveLength(1);
    expect(warn.mock.calls.flat().join(' ')).toContain('PREVIEW_OVERLAY_FAILED');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('abc');
    warn.mockRestore();
  });
});
