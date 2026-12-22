// T-111 phase 05 s5: how image clips get through the frame renderer. They are drawn from their still whether playing or paused, are
// counted as fresh in every slot they are drawn (a static layer that never "uploads a new frame" must not look like a stall), are
// captured at the capture size from the image cache, and never become a `<video>` pool element.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wantedClips } from '../../../../src/renderer/preview-engine/frame-plan';
import { createFrameRenderer } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { AudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';
import type { GlCompositor, GlLayer } from '../../../../src/renderer/preview-engine/gl-compositor';
import { createImageStills } from '../../../../src/renderer/preview-engine/image-stills';
import type { ImageStills } from '../../../../src/renderer/preview-engine/image-stills';
import { stillRequestsAt } from '../../../../src/renderer/preview-engine/layers';
import { createStillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import type { ProjectV1 } from '../../../../src/shared/project/project-types';
import { buildTimelineIndex } from '../../../../src/shared/project/timeline-index';
import type { TimelineIndex } from '../../../../src/shared/project/timeline-index';
import { FakeBitmap } from '../../../support/fake-bitmap';
import { makeImageAsset } from '../../../support/image-asset';
import { makeClip, makeProject, makeTrack } from '../../../support/project-builder';
import { build } from './frame-plan-fixtures';

const S = 1_000_000;
const unused = (): never => {
  throw new Error('not used here');
};
const bitmapFor = (r: StillRequest): ImageBitmap => new FakeBitmap(r.width, r.height);

/** V1: one 3 s image clip at 1 s (sourceIn 5 s on purpose). */
function scene() {
  const picture = makeImageAsset();
  const track = makeTrack('video', { order: 0 });
  const clip = makeClip({ trackId: track.id, assetId: picture.id, timelineStartUs: 1 * S, sourceInUs: 5 * S, sourceOutUs: 8 * S });
  const project = makeProject({ assets: [picture], tracks: [track], clips: [clip] });
  return { picture, clip, project, idx: buildTimelineIndex(project) };
}

function harness<S extends { project: ProjectV1; idx: TimelineIndex }>(s: S) {
  const draws: GlLayer[][] = [];
  const captured: GlLayer[][] = [];
  const gl: GlCompositor = {
    render: (layers) => (draws.push(layers), { uploaded: 0, fresh: [] }), // a still layer never reports itself: the renderer must
    renderToDataUrl: (layers) => (captured.push(layers), 'data:image/png;base64,AA=='),
    releaseTexture: unused,
    isLost: () => false,
    errorCount: () => 0,
    dispose: unused,
  };
  const audio: AudioEngine = { attach: unused, detach: unused, setGain: unused, resume: unused, timeSeconds: unused, state: unused, sourceCount: unused, dispose: unused };
  const pool = createVideoPool<HTMLVideoElement>({ create: unused });
  const fetch = vi.fn(async (r: StillRequest) => bitmapFor(r));
  const videoFetch = vi.fn(async (r: StillRequest) => bitmapFor(r));
  const onStillReady = vi.fn();
  const stills = createStillFrames({ fetch: videoFetch, debounceMs: 250, cap: 4 });
  const real = createImageStills({ fetch });
  const follow = vi.fn(real.follow);
  const images: ImageStills = { ...real, follow };
  const renderer = createFrameRenderer({ canvas: { width: s.project.settings.width, height: s.project.settings.height } as HTMLCanvasElement, pool, audio, gl, stills, images, onStillReady });
  renderer.setScene({ project: s.project, idx: s.idx, derived: new Map(), fps: 30, maxElements: 2 });
  return { ...s, renderer, draws, captured, fetch, videoFetch, onStillReady, follow };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('image clips in the frame renderer', () => {
  it('test_layers_stillRequestsAt_image_clip_has_sourceUs_0_at_any_frame', () => {
    // Arrange
    const { project, idx, picture } = scene();
    // Act: frame 75 of the timeline is 1.5 s into the clip; a video would map that to sourceIn + 1.5 s = 6.5 s
    const wants = stillRequestsAt(project, idx, 2_500_000, 1080, 1920);
    // Assert
    expect(wants).toHaveLength(1);
    expect(wants[0]?.req).toEqual({ asset: picture, sourceUs: 0, fps: 30, width: 1080, height: 1920 });
  });

  it('test_wantedClips_image_clip_is_never_a_pool_element_even_with_a_proxy_url', () => {
    // Arrange: a (wrong) proxy url for the picture must not put it in the `<video>` pool
    const { idx, picture } = scene();
    const derived = new Map([[picture.id, { proxyUrl: `beto-media://local/proxies/${picture.id}.mp4` }]]);
    // Act + Assert
    expect(wantedClips(idx, derived, 2 * S)).toEqual([]);
  });

  it('test_frameRenderer_playing_image_clip_with_cached_still_is_drawn_and_reported_fresh', async () => {
    // Arrange: playing (sync told so); the picture was fetched by an earlier draw
    const h = harness(scene());
    h.renderer.sync(2 * S, true);
    await h.renderer.draw(2 * S, new Map());
    await vi.advanceTimersByTimeAsync(0);
    // Act
    const outcome = await h.renderer.draw(2 * S + 33_333, new Map());
    // Assert
    expect(h.draws.at(-1)?.map((l) => l.clipId)).toEqual([h.clip.id]);
    expect(h.draws.at(-1)?.[0]?.still).toBeDefined();
    expect(outcome.fresh).toEqual([{ clipId: h.clip.id, contentUs: 2 * S + 33_333 }]);
    expect(outcome.wanted).toEqual([h.clip.id]);
    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(h.videoFetch).not.toHaveBeenCalled();
  });

  it('test_frameRenderer_playing_image_clip_without_its_still_yet_is_wanted_but_not_fresh', async () => {
    // Arrange: nothing cached, the fetch has not answered
    const h = harness(scene());
    h.fetch.mockImplementation(() => new Promise<ImageBitmap>(() => undefined));
    h.renderer.sync(2 * S, true);
    // Act
    const outcome = await h.renderer.draw(2 * S, new Map());
    // Assert: a drop (wanted, nothing fresh), and the picture is being asked for at the project size
    expect(outcome.wanted).toEqual([h.clip.id]);
    expect(outcome.fresh).toEqual([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.fetch).toHaveBeenCalledWith(expect.objectContaining({ sourceUs: 0, width: h.project.settings.width, height: h.project.settings.height }));
  });

  it('test_frameRenderer_paused_image_arrival_asks_the_engine_to_redraw', async () => {
    // Arrange: paused on the picture
    const h = harness(scene());
    h.renderer.sync(2 * S, false);
    // Act
    await h.renderer.draw(2 * S, new Map());
    await vi.advanceTimersByTimeAsync(0);
    // Assert
    expect(h.onStillReady).toHaveBeenCalled();
  });

  it('test_frameRenderer_capture_image_clip_is_decoded_at_capture_size_from_the_image_cache', async () => {
    // Arrange
    const h = harness(scene());
    h.renderer.sync(2 * S, false);
    // Act
    const done = h.renderer.capture(2 * S, 720, 1280);
    await vi.advanceTimersByTimeAsync(0);
    await done;
    // Assert
    expect(h.fetch).toHaveBeenCalledWith(expect.objectContaining({ sourceUs: 0, width: 720, height: 1280 }));
    expect(h.videoFetch).not.toHaveBeenCalled();
    expect(h.captured.at(-1)?.[0]?.still?.width).toBe(720);
  });

  it('test_frameRenderer_project_without_pictures_never_runs_the_image_path', async () => {
    // Arrange: a video-only project (the playback hot path of every project that has no picture)
    const built = build(['video'], [[0, 0, 0, 10 * S]]);
    const h = harness({ project: built.project, idx: built.idx });
    h.renderer.sync(2 * S, true);
    // Act
    await h.renderer.draw(2 * S, new Map());
    await vi.advanceTimersByTimeAsync(0);
    // Assert: no picture request, no lookahead, no image fetch
    expect(h.follow).not.toHaveBeenCalled();
    expect(h.fetch).not.toHaveBeenCalled();
  });
});
