// What a draw reports to the frame statistics (AC-015, code review M-1): `wanted` lists the video clips that must be on screen
// at t, whether or not anything could be drawn; an empty list is a gap (idle). A wanted clip whose element is missing or has
// no data is a stall, not a gap, and the statistics must count it as dropped.
import { describe, expect, it } from 'vitest';
import { createFrameRenderer } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { AudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';
import type { Active } from '../../../../src/renderer/preview-engine/frame-renderer';
import type { GlCompositor } from '../../../../src/renderer/preview-engine/gl-compositor';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import type { PoolEntry } from '../../../../src/renderer/preview-engine/video-pool';
import { createFrameStats } from '../../../../src/renderer/preview-engine/frame-stats';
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
