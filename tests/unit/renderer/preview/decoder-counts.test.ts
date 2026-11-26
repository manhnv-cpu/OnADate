// Decoder-side counts of the pool (rVFC presented frames, getVideoPlaybackQuality dropped frames), summed over every clip an
// element served: the perf spec compares them with the preview's frame statistics.
import { describe, expect, it } from 'vitest';
import { wantedClips } from '../../../../src/renderer/preview-engine/frame-plan';
import { debugSnapshot } from '../../../../src/renderer/preview-engine/engine-debug';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import { FakeEl, build } from './frame-plan-fixtures';

describe('decoderCounts', () => {
  it('test_decoderCounts_totals_survive_an_element_moving_to_the_next_clip', () => {
    // Arrange: clip A 0-4 s and clip C 20-24 s share one element
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000], [0, 20_000_000, 0, 4_000_000]]);
    const created: FakeEl[] = [];
    const pool = createVideoPool<FakeEl>({ create: () => (created[created.length] = new FakeEl()) });
    const sync = (t: number): void => void pool.sync(wantedClips(idx, derived, t), { tUs: t, playing: false, fps: 30, maxElements: 1 });
    sync(1_000_000);
    created[0]?.presentFrame(1);
    created[0]?.presentFrame(1.03);
    created[0]?.presentFrame(1.06);
    if (created[0]) created[0].droppedByDecoder = 2;
    // Act: the playhead leaves A (its element is released, the browser resets its counters), then C gets the element
    sync(12_000_000);
    sync(21_000_000);
    created[0]?.presentFrame(21);
    // Assert: 3 + 1 presented, 2 dropped, counted once each
    expect(pool.decoderTotals()).toEqual({ presented: 4, dropped: 2 });
  });

  it('test_decoderCounts_element_without_a_frame_callback_counts_nothing', () => {
    // Arrange
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const pool = createVideoPool<FakeEl>({ create: () => Object.assign(new FakeEl(), { requestVideoFrameCallback: undefined }) });
    // Act
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements: 1 });
    // Assert
    expect(pool.decoderTotals()).toEqual({ presented: 0, dropped: 0 });
  });

  it('test_decoderCounts_byClip_keeps_each_clip_apart_so_a_stalled_track_is_not_averaged_away', () => {
    // Arrange: two video tracks, one clip each, both on screen at 1 s (perf AC-015, code review M-2)
    const { idx, derived, clips } = build(['video', 'video'], [[0, 0, 0, 4_000_000], [1, 0, 0, 4_000_000]]);
    const created: FakeEl[] = [];
    const pool = createVideoPool<FakeEl>({ create: () => (created[created.length] = new FakeEl()) });
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements: 2 });
    // Act: the first clip's element presents 3 frames, the second one stalls after 1 and reports a dropped frame
    for (const t of [1, 1.03, 1.06]) created[0]?.presentFrame(t);
    created[1]?.presentFrame(1);
    if (created[1]) created[1].droppedByDecoder = 1;
    // Assert
    expect(pool.decoderByClip()).toEqual({ [clips[0]?.id ?? '']: { presented: 3, dropped: 0 }, [clips[1]?.id ?? '']: { presented: 1, dropped: 1 } });
    expect(pool.decoderTotals()).toEqual({ presented: 4, dropped: 1 });
  });

  it('test_decoderCounts_byClip_survives_the_clip_losing_its_element', () => {
    // Arrange: one clip 0-4 s, another 20-24 s on the same track, one element
    const { idx, derived, clips } = build(['video'], [[0, 0, 0, 4_000_000], [0, 20_000_000, 0, 4_000_000]]);
    const created: FakeEl[] = [];
    const pool = createVideoPool<FakeEl>({ create: () => (created[created.length] = new FakeEl()) });
    const sync = (t: number): void => void pool.sync(wantedClips(idx, derived, t), { tUs: t, playing: false, fps: 30, maxElements: 1 });
    sync(1_000_000);
    created[0]?.presentFrame(1);
    created[0]?.presentFrame(1.03);
    // Act: the element moves on to the second clip
    sync(12_000_000);
    sync(21_000_000);
    created[0]?.presentFrame(21);
    // Assert: the first clip keeps the 2 frames it got, the second has 1
    expect(pool.decoderByClip()).toEqual({ [clips[0]?.id ?? '']: { presented: 2, dropped: 0 }, [clips[1]?.id ?? '']: { presented: 1, dropped: 0 } });
  });

  it('test_engineDebug_snapshot_exposes_the_decoder_frames_of_every_clip', () => {
    // Arrange: only the pool matters to this field
    const byClip = { c1: { presented: 7, dropped: 1 } };
    const pool = { decoderTotals: () => ({ presented: 7, dropped: 1 }), decoderByClip: () => byClip, elementCount: () => 0, liveCount: () => 0, playFailures: () => 0 };
    const stub = { state: () => 'running', sourceCount: () => 0, errorCount: () => 0, isLost: () => false };
    // Act
    const info = debugSnapshot({ projectId: 'p', assets: [], derived: new Map(), pool: pool as never, audio: stub as never, gl: stub as never, maxElements: 2, positionUs: 0, renderErrors: 0 });
    // Assert
    expect(info.decoderFramesByClip).toEqual(byClip);
    expect(info.decoderFramesPresented).toBe(7);
  });
});
