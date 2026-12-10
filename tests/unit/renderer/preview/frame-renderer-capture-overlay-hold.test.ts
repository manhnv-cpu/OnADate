// Review 09a Low 2 (carried to phase 10b): `capture()` took its overlay bitmaps BEFORE it waited for the stills (`ensure`). With one cache
// shared with the on-screen draws, the edits and draws of that wait could evict and close the capture's bitmap, and the compositor would
// skip a width-0 bitmap without a word: a PNG without its text. A capture now owns its bitmaps, checks them right before drawing
// (PREVIEW_OVERLAY_LOST when one is closed) and closes them in `finally`. Real overlay pass and cache; only the canvas drawing is replaced.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import type { StillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import { RASTER_CACHE_CAP, rasterCache } from '../../../../src/renderer/text-rasterizer/raster-cache';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { S, setup, unused } from './capture-harness';

vi.mock('../../../../src/renderer/text-rasterizer/rasterize-text', () => ({
  rasterizeText: vi.fn(async (i: { text: string }) => ({ width: 100 + i.text.length, height: 20 })),
}));

interface FakeBitmap {
  width: number;
  height: number;
  close: ReturnType<typeof vi.fn<() => void>>;
}
let made: FakeBitmap[] = [];
beforeEach(() => {
  rasterCache.clear();
  vi.mocked(rasterizeText).mockClear();
  made = [];
  vi.stubGlobal('createImageBitmap', async (c: { width: number; height: number }) => {
    const b: FakeBitmap = { width: c.width, height: c.height, close: vi.fn<() => void>(() => void (b.width = 0)) };
    made.push(b);
    return b;
  });
});

const projectWith = (text: string): ProjectV1 => {
  const track = makeTrack('text', { order: 0 });
  return makeProject({ tracks: [track], textOverlays: [makeTextOverlay({ trackId: track.id, text, timelineStartUs: 0, durationUs: 10 * S })] });
};
const scene = (p: ProjectV1) => ({ project: p, idx: buildTimelineIndex(p), derived: new Map(), fps: 30 as const, maxElements: 4 });

/** A renderer whose `ensure` waits until the test says so, with a text on screen at 1 s. */
function held() {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const waiting = vi.fn();
  const stills: StillFrames = { get: () => undefined, want: () => undefined, ensure: () => (waiting(), gate), cancel: unused, errors: () => 0, dispose: unused };
  const h = setup({ clipSpecs: [], tracks: [], stills: () => stills });
  h.renderer.setScene(scene(projectWith('capture me')));
  return { ...h, release, waiting };
}

describe('frameRenderer capture overlay hold', () => {
  it('test_frameRenderer_capture_overlay_survives_text_edits_during_ensure', async () => {
    // Arrange: a capture that is waiting for its stills
    const { renderer, captures, release, waiting } = held();
    const captured = renderer.capture(1 * S, 1920, 1080);
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    // Act: while it waits, the user edits the text one more time than the cache holds, and every edit is drawn on screen
    for (let k = 0; k <= RASTER_CACHE_CAP; k++) {
      renderer.setScene(scene(projectWith(`edit ${k}`)));
      await renderer.draw(1 * S, new Map());
    }
    release();
    // Assert: the capture still has its text bitmap, open, at the size it was drawn
    await expect(captured).resolves.toMatch(/^data:image\/png/);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.overlayWidths).toEqual([110]);
  });

  it('test_frameRenderer_capture_with_closed_overlay_throws_PREVIEW_OVERLAY_LOST', async () => {
    // Arrange: the capture waits; something closes its bitmap meanwhile (the case the owner's ADR names)
    const { renderer, captures, release, waiting } = held();
    const captured = renderer.capture(1 * S, 1920, 1080).then(() => 'captured', (e: Error) => e.message);
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    made.forEach((b) => b.close());
    // Act
    release();
    // Assert: an error, not a PNG without its text; nothing was drawn
    expect(await captured).toBe('PREVIEW_OVERLAY_LOST');
    expect(captures).toHaveLength(0);
  });

  it('test_frameRenderer_capture_draws_overlays_at_the_preset_size_not_the_canvas_size', async () => {
    // Arrange: the canvas is 1920x1080 (harness); the capture is for the 720p preset; the fake picture is a tenth of its frame
    const { renderer, captures, release, waiting } = held();
    vi.mocked(rasterizeText).mockImplementationOnce(async (i) => ({ width: i.frameWidth / 10, height: i.frameHeight / 10 }) as OffscreenCanvas);
    // Act
    const captured = renderer.capture(1 * S, 1280, 720);
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    release();
    await captured;
    // Assert: drawn for the preset frame (what the export PNG uses), so the overlay is the preset-sized picture
    expect(vi.mocked(rasterizeText).mock.calls.map(([i]) => [i.frameWidth, i.frameHeight])).toEqual([[1280, 720]]);
    expect(captures[0]?.overlayWidths).toEqual([128]);
  });

  it('test_frameRenderer_capture_closes_its_overlay_bitmaps_after_drawing', async () => {
    // Arrange + Act
    const { renderer, release, waiting } = held();
    const captured = renderer.capture(1 * S, 1920, 1080);
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    release();
    await captured;
    // Assert: the one bitmap it made is closed once the PNG exists
    expect(made).toHaveLength(1);
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
  });

  it('test_frameRenderer_capture_closes_its_overlay_bitmaps_when_a_still_is_missing', async () => {
    // Arrange: a clip needs a still and the cache has none after ensure (PREVIEW_STILL_FAILED), with a text on screen
    const stills: StillFrames = { get: () => undefined, want: () => undefined, ensure: async () => undefined, cancel: unused, errors: () => 0, dispose: unused };
    const h = setup({ clipSpecs: [[0, 0, 0, 5 * S]], tracks: ['video'], stills: () => stills });
    const text = makeTrack('text', { order: 5 });
    const project = { ...h.built.project, tracks: [...h.built.project.tracks, text], textOverlays: [makeTextOverlay({ trackId: text.id, text: 'abc', timelineStartUs: 0, durationUs: 5 * S })] };
    h.renderer.setScene(scene(project));
    // Act
    const outcome = await h.renderer.capture(1 * S, 1920, 1080).then(() => 'captured', (e: Error) => e.message);
    // Assert
    expect(outcome).toBe('PREVIEW_STILL_FAILED');
    expect(made).toHaveLength(1);
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
  });
});
