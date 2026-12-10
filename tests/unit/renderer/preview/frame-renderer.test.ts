// What a draw reports to the frame statistics (AC-015, code review M-1): `wanted` lists the video clips that must be on screen
// at t, whether or not anything could be drawn; an empty list is a gap (idle). A wanted clip whose element is missing or has
// no data is a stall, not a gap, and the statistics must count it as dropped.
import { describe, expect, it, vi } from 'vitest';
import { createFrameRenderer } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { AudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';
import type { Active } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { GlCompositor, GlLayer } from '../../../../src/renderer/preview-engine/gl-compositor';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import type { PoolEntry } from '../../../../src/renderer/preview-engine/video-pool';
import { createFrameStats } from '../../../../src/renderer/preview-engine/frame-stats';
import { createStillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillFrames, StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { build } from './frame-plan-fixtures';

const S = 1_000_000;

type Render = GlCompositor['render'];
const unusedByDraw = (): never => {
  throw new Error('not used by draw()');
};
function setup(clipSpecs: [number, number, number, number][], lost = false, render: Render = () => ({ uploaded: 0, fresh: [] })) {
  const built = build(['video'], clipSpecs);
  const gl: GlCompositor = { render, renderToDataUrl: unusedByDraw, releaseTexture: unusedByDraw, isLost: () => lost, errorCount: () => 0, dispose: unusedByDraw };
  const audio: AudioEngine = { attach: unusedByDraw, detach: unusedByDraw, setGain: unusedByDraw, resume: unusedByDraw, timeSeconds: unusedByDraw, state: unusedByDraw, sourceCount: unusedByDraw, dispose: unusedByDraw };
  const pool = createVideoPool<HTMLVideoElement>({ create: unusedByDraw });
  const canvas = { width: 1280, height: 720 } as HTMLCanvasElement; // draw() reads only the size
  const renderer = createFrameRenderer({ canvas, pool, audio, gl });
  renderer.setScene({ project: built.project, idx: built.idx, derived: built.derived, fps: 30, maxElements: 4 });
  return { built, renderer };
}
const entryFor = (clipId: string, readyState: number): PoolEntry<HTMLVideoElement> =>
  ({ clipId, el: { readyState, videoWidth: 1280 } as HTMLVideoElement, frames: 0, mediaTimeUs: -1, live: true, url: '', lastSeekMs: 0, inflight: null });

describe('frameRenderer draw outcome', () => {
  it('test_frameRenderer_wanted_clip_without_an_element_is_still_wanted', async () => {
    // Arrange: a clip is on the timeline at 1 s, the pool has no element for it
    const { built, renderer } = setup([[0, 0, 0, 10 * S]]);
    // Act
    const outcome = await renderer.draw(1 * S, new Map() as Active);
    // Assert
    expect(outcome.wanted).toEqual([built.clips[0]?.id]);
    expect(outcome.fresh).toEqual([]);
  });

  it('test_frameRenderer_wanted_clip_whose_element_has_no_data_is_still_wanted', async () => {
    // Arrange: the element exists but readyState 0 and no frame presented (layers.ts skips it)
    const { built, renderer } = setup([[0, 0, 0, 10 * S]]);
    const clipId = built.clips[0]?.id ?? '';
    // Act
    const outcome = await renderer.draw(1 * S, new Map([[clipId, entryFor(clipId, 0)]]));
    // Assert
    expect(outcome.wanted).toEqual([clipId]);
  });

  it('test_frameRenderer_gap_with_no_clip_wanted_has_an_empty_wanted_list', async () => {
    // Arrange: the only clip ends at 2 s; ask for 5 s
    const { renderer } = setup([[0, 0, 0, 2 * S]]);
    // Act
    const outcome = await renderer.draw(5 * S, new Map() as Active);
    // Assert
    expect(outcome.wanted).toEqual([]);
  });

  it('test_frameRenderer_lost_context_still_reports_the_wanted_clip', async () => {
    // Arrange: the context was lost while the draw was in flight
    const { built, renderer } = setup([[0, 0, 0, 10 * S]], true);
    // Act
    const outcome = await renderer.draw(1 * S, new Map() as Active);
    // Assert: nothing drawn, but the clip was wanted: a drop, not a gap
    expect(outcome).toEqual({ fresh: [], wanted: [built.clips[0]?.id] });
  });

  it('test_frameRenderer_uploaded_layer_is_reported_fresh_under_its_clip_id', async () => {
    // Arrange: the element is drawable and the compositor uploaded a new frame for it
    const { built, renderer } = setup([[0, 0, 0, 10 * S]], false, (layers) => ({ uploaded: layers.length, fresh: layers.map((l) => ({ clipId: l.clipId, contentUs: l.contentUs })) }));
    const clipId = built.clips[0]?.id ?? '';
    // Act
    const outcome = await renderer.draw(1 * S, new Map([[clipId, entryFor(clipId, 4)]]));
    // Assert
    expect(outcome.wanted).toEqual([clipId]);
    expect(outcome.fresh).toEqual([{ clipId, contentUs: 1 * S }]);
  });

  it('test_frameRenderer_stats_fed_with_a_wanted_clip_that_has_no_element_report_the_slots_as_dropped', async () => {
    // Arrange: 1 s of animation frames, the clip is wanted but the pool never delivers an element
    const { renderer } = setup([[0, 0, 0, 10 * S]]);
    const stats = createFrameStats(30);
    stats.start(0);
    // Act
    for (let i = 0; i <= 60; i++) {
      const t = i * 16_667;
      const outcome = await renderer.draw(t, new Map() as Active);
      stats.tick(t, outcome.fresh, outcome.wanted);
    }
    // Assert: the old `idle = nothing drawn` rule reported 0 dropped here
    expect(stats.snapshot()).toMatchObject({ presented: 0, dropped: 30 });
  });

  it('test_frameRenderer_stats_fed_with_a_real_gap_report_no_drops', async () => {
    // Arrange: nothing is on the timeline at these times
    const { renderer } = setup([[0, 0, 0, 1 * S]]);
    const stats = createFrameStats(30);
    stats.start(5 * S);
    // Act
    for (let i = 0; i <= 60; i++) {
      const t = 5 * S + i * 16_667;
      const outcome = await renderer.draw(t, new Map() as Active);
      stats.tick(t, outcome.fresh, outcome.wanted);
    }
    // Assert
    expect(stats.snapshot().dropped).toBe(0);
  });
});

// Still frames (phase 09a): paused positions and captures take the picture from the ORIGINAL through main, never while playing.
const noProxy = new Map<string, { proxyUrl?: string }>(); // no proxy: the pool has nothing to create, only the stills are in play
function withStills(clipSpecs: [number, number, number, number][], fetch: (r: StillRequest) => Promise<ImageBitmap>, tracks: ('video' | 'audio')[] = ['video']) {
  const built = build(tracks, clipSpecs);
  const renders: GlLayer[][] = [];
  const calls: { layers: GlLayer[]; width: number; height: number }[] = [];
  const gl: GlCompositor = {
    render: (layers) => (renders.push(layers), { uploaded: 0, fresh: [] }),
    renderToDataUrl: (layers, _o, width, height) => {
      calls.push({ layers, width, height });
      return 'data:image/png;base64,AA==';
    },
    releaseTexture: unusedByDraw, isLost: () => false, errorCount: () => 0, dispose: unusedByDraw,
  };
  const audio: AudioEngine = { attach: unusedByDraw, detach: unusedByDraw, setGain: unusedByDraw, resume: unusedByDraw, timeSeconds: unusedByDraw, state: unusedByDraw, sourceCount: unusedByDraw, dispose: unusedByDraw };
  const pool = createVideoPool<HTMLVideoElement>({ create: unusedByDraw });
  const stills = createStillFrames({ fetch, debounceMs: 0, cap: 4 });
  const ready = vi.fn();
  const renderer = createFrameRenderer({ canvas: { width: 1920, height: 1080 } as HTMLCanvasElement, pool, audio, gl, stills, onStillReady: ready });
  renderer.setScene({ project: built.project, idx: built.idx, derived: noProxy, fps: 30, maxElements: 4 });
  return { built, renderer, stills, calls, renders, ready };
}
const bitmapFake = (): ImageBitmap => ({ width: 1920, height: 1080, close: () => undefined }) as ImageBitmap;

describe('frameRenderer still frames', () => {
  it('test_frameRenderer_capture_uses_still_at_capture_size_for_every_layer', async () => {
    // Arrange: two video tracks, a clip on each at 1 s; the second starts 0.5 s into its source
    const requests: StillRequest[] = [];
    const { built, renderer, calls } = withStills([[0, 0, 0, 10 * S], [1, 0, 500_000, 10 * S]], async (r) => (requests.push(r), bitmapFake()), ['video', 'video']);
    // Act
    await renderer.capture(1 * S, 1280, 720);
    // Assert: one decode per layer, at the CAPTURE size, one after the other, from the source time the export would use
    expect(requests.map((r) => [r.width, r.height, r.sourceUs])).toEqual([[1280, 720, 1 * S], [1280, 720, 1 * S + 500_000]]);
    expect(requests.every((r) => r.asset.id === built.assetId)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.layers.map((l) => [l.clipId, l.still !== undefined])).toEqual(built.clips.map((c) => [c.id, true]));
    expect([calls[0]?.width, calls[0]?.height]).toEqual([1280, 720]);
  });

  it('test_frameRenderer_capture_still_failure_throws_preview_still_failed', async () => {
    // Arrange: main cannot decode the file
    const { renderer, calls } = withStills([[0, 0, 0, 10 * S]], () => Promise.reject(new Error('IPC failed')));
    // Act
    const outcome = renderer.capture(1 * S, 1920, 1080).then(() => 'captured', (e: Error) => e.message);
    // Assert: an error, never a proxy-quality PNG that would hide it (R-001)
    expect(await outcome).toBe('PREVIEW_STILL_FAILED');
    expect(calls).toHaveLength(0);
  });

  it('test_frameRenderer_capture_at_the_very_end_uses_the_last_frame_of_the_clip', async () => {
    // Arrange: a 2 s clip; capture asks for durationUs - 1 (the controller's "last frame" time)
    const requests: StillRequest[] = [];
    const { renderer } = withStills([[0, 0, 0, 2 * S]], async (r) => (requests.push(r), bitmapFake()));
    // Act
    await renderer.capture(2 * S - 1, 1920, 1080);
    // Assert: frame 59 of 60, not a frame past the clip
    expect(requests.map((r) => r.sourceUs)).toEqual([Math.round((59 * S) / 30)]);
  });

  it('test_frameRenderer_draw_while_playing_requests_no_still', async () => {
    // Arrange
    const fetch = vi.fn(async () => bitmapFake());
    const { renderer, stills } = withStills([[0, 0, 0, 10 * S]], fetch);
    const want = vi.spyOn(stills, 'want');
    renderer.sync(1 * S, true);
    // Act
    await renderer.draw(1 * S, new Map() as Active);
    await new Promise((r) => setTimeout(r, 10));
    // Assert
    expect(want).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('test_frameRenderer_draw_while_paused_wants_a_still_per_layer_at_project_size', async () => {
    // Arrange
    const { renderer, stills, built } = withStills([[0, 0, 0, 10 * S]], async () => bitmapFake());
    const want = vi.spyOn(stills, 'want');
    renderer.sync(1 * S, false);
    // Act
    await renderer.draw(1 * S, new Map() as Active);
    // Assert
    const reqs = (want.mock.calls[0]?.[0] ?? []) as StillRequest[];
    expect(reqs.map((r) => [r.asset.id, r.sourceUs, r.fps, r.width, r.height])).toEqual([[built.assetId, 1 * S, 30, 1920, 1080]]);
  });

  it('test_frameRenderer_pressing_play_cancels_the_waiting_still', async () => {
    // Arrange: paused draw left a still waiting
    const { renderer, stills } = withStills([[0, 0, 0, 10 * S]], async () => bitmapFake());
    renderer.sync(1 * S, false);
    await renderer.draw(1 * S, new Map() as Active);
    const cancel = vi.spyOn(stills as StillFrames, 'cancel');
    // Act
    renderer.sync(1 * S, true);
    // Assert
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('test_frameRenderer_cached_still_replaces_the_proxy_and_tells_when_it_arrives', async () => {
    // Arrange: paused draw -> the still is fetched -> the engine is told to redraw -> the redraw uses it
    const { renderer, ready, built, renders } = withStills([[0, 0, 0, 10 * S]], async () => bitmapFake());
    renderer.sync(1 * S, false);
    await renderer.draw(1 * S, new Map() as Active);
    await vi.waitFor(() => expect(ready).toHaveBeenCalledTimes(1));
    // Act: the redraw (what controller.refresh does)
    renderer.sync(1 * S, false);
    await renderer.draw(1 * S, new Map() as Active);
    // Assert: the first draw had nothing to show (no proxy), the redraw draws the still; nothing more to fetch (no second callback)
    expect(renders.map((layers) => layers.map((l) => [l.clipId, l.still !== undefined]))).toEqual([[], [[built.clips[0]?.id, true]]]);
    await new Promise((r) => setTimeout(r, 10));
    expect(ready).toHaveBeenCalledTimes(1);
  });
});
