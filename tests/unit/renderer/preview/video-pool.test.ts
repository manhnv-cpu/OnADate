// `<video>` pool with fake elements: preroll, release, source time, cap, and the resync rules of a playing element.
import { describe, expect, it } from 'vitest';
import { wantedClips } from '../../../../src/renderer/preview-engine/frame-plan';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import { FakeEl, build, urlOf } from './frame-plan-fixtures';

function makePool(maxElements = 6, nowMs: () => number = () => 0) {
  const created: FakeEl[] = [];
  const pool = createVideoPool<FakeEl>({
    create: () => {
      const el = new FakeEl();
      created.push(el);
      return el;
    },
    nowMs,
  });
  return { pool, created, maxElements };
}

describe('videoPool', () => {
  it('test_videoPool_preroll_next_clip_1s_before_cut', () => {
    // Arrange: A 0-4 s, B 4-8 s (B plays the source from 2 s) on one track, nothing playing
    const { idx, derived, assetId } = build(['video'], [[0, 0, 0, 4_000_000], [0, 4_000_000, 2_000_000, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    // Act: 1.1 s before the cut, then exactly 1 s before it
    pool.sync(wantedClips(idx, derived, 2_900_000), { tUs: 2_900_000, playing: false, fps: 30, maxElements });
    const before = created.length;
    pool.sync(wantedClips(idx, derived, 3_000_000), { tUs: 3_000_000, playing: false, fps: 30, maxElements });
    // Assert: B got its own element, parked paused on its first frame
    expect(before).toBe(1);
    expect(created).toHaveLength(2);
    const preroll = created[1];
    expect(preroll?.src).toBe(urlOf(assetId));
    expect(preroll?.paused).toBe(true);
    expect(preroll?.currentTime).toBeCloseTo(2.0, 2);
  });

  it('test_videoPool_releases_elements_outside_window', () => {
    // Arrange: A 0-4 s and C 20-24 s
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000], [0, 20_000_000, 0, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements });
    const first = created[0];
    // Act: jump far away, then to C
    pool.sync(wantedClips(idx, derived, 12_000_000), { tUs: 12_000_000, playing: false, fps: 30, maxElements });
    const afterGap = { src: first?.src, paused: first?.paused, live: pool.liveCount() };
    pool.sync(wantedClips(idx, derived, 21_000_000), { tUs: 21_000_000, playing: false, fps: 30, maxElements });
    // Assert: the element of A was emptied, then reused for C (no new element, no leak)
    expect(afterGap).toEqual({ src: '', paused: true, live: 0 });
    expect(created).toHaveLength(1);
    expect(first?.src).not.toBe('');
    expect(pool.elementCount()).toBe(1);
  });

  it('test_videoPool_source_time_equals_sourceIn_plus_offset', () => {
    // Arrange: clip on the timeline at 2 s, source from 1.5 s; playhead 1 s into it
    const { idx, derived, clips } = build(['video'], [[0, 2_000_000, 1_500_000, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    // Act
    const { active } = pool.sync(wantedClips(idx, derived, 3_000_000), { tUs: 3_000_000, playing: false, fps: 30, maxElements });
    // Assert: 1.5 + 1.0 s (plus the 1 ms bias that puts a paused seek inside the frame, not on its edge)
    expect(active.get(clips[0]?.id ?? '')?.el).toBe(created[0]);
    expect(created[0]?.currentTime).toBeGreaterThanOrEqual(2.5);
    expect(created[0]?.currentTime).toBeLessThan(2.5015);
  });

  it('test_videoPool_never_creates_more_elements_than_the_cap_and_keeps_active_clips_first', () => {
    // Arrange: 2 active clips (2 tracks) and 2 upcoming ones, cap 3
    const { idx, derived, clips } = build(['video', 'video'], [[0, 0, 0, 2_000_000], [1, 0, 0, 2_000_000], [0, 2_000_000, 0, 2_000_000], [1, 2_000_000, 0, 2_000_000]]);
    const { pool, created } = makePool();
    // Act
    const { active } = pool.sync(wantedClips(idx, derived, 1_500_000), { tUs: 1_500_000, playing: false, fps: 30, maxElements: 3 });
    // Assert
    expect(created).toHaveLength(3);
    expect(active.size).toBe(2);
    expect([...active.keys()].sort()).toEqual([clips[0]?.id, clips[1]?.id].sort());
  });

  it('test_videoPool_playing_starts_active_element_at_source_time_and_parks_preroll_paused', () => {
    // Arrange: A 0-4 s playing at 3.5 s, B starts at 4 s
    const { idx, derived, clips } = build(['video'], [[0, 0, 0, 4_000_000], [0, 4_000_000, 0, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    // Act
    pool.sync(wantedClips(idx, derived, 3_500_000), { tUs: 3_500_000, playing: true, fps: 30, maxElements });
    // Assert
    const [a, b] = created;
    expect(a?.paused).toBe(false);
    expect(a?.currentTime).toBeCloseTo(3.5, 3);
    expect(b?.paused).toBe(true);
    expect(clips).toHaveLength(2);
  });

  it('test_videoPool_playing_element_is_resynced_only_past_one_frame_and_not_more_than_once_per_cooldown', () => {
    // Arrange: a playing clip; the element then drifts
    const { idx, derived } = build(['video'], [[0, 0, 0, 10_000_000]]);
    let now = 0;
    const { pool, created, maxElements } = makePool(6, () => now);
    const step = (tUs: number) => pool.sync(wantedClips(idx, derived, tUs), { tUs, playing: true, fps: 30, maxElements });
    step(1_000_000);
    const el = created[0];
    if (!el) throw new Error('no element');
    el.seeks = [];
    const seekCount = (): number => el.seeks.length;
    // Act + Assert: 20 ms behind (inside a 30 fps frame): left alone
    now = 1000;
    el.advanceTo(2.0 - 0.02);
    step(2_000_000);
    expect(seekCount()).toBe(0);
    // 60 ms behind: hard seek to the audio-clock position
    now = 2000;
    el.advanceTo(3.0 - 0.06);
    step(3_000_000);
    expect(seekCount()).toBe(1);
    expect(el.seeks[0]).toBeCloseTo(3.0, 3);
    // still 60 ms behind 100 ms later: cooldown, no seek storm
    now = 2100;
    el.advanceTo(3.1 - 0.06);
    step(3_100_000);
    expect(seekCount()).toBe(1);
    // and again after the cooldown
    now = 2600;
    el.advanceTo(3.6 - 0.06);
    step(3_600_000);
    expect(seekCount()).toBe(2);
  });

  it('test_videoPool_paused_does_not_reseek_an_element_already_on_the_frame', () => {
    // Arrange
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    const opts = { tUs: 1_000_000, playing: false, fps: 30 as const, maxElements };
    pool.sync(wantedClips(idx, derived, 1_000_000), opts);
    const el = created[0];
    if (!el) throw new Error('no element');
    const before = el.currentTime;
    el.seeks = [];
    // Act: same playhead again (a re-render, a project edit elsewhere)
    pool.sync(wantedClips(idx, derived, 1_000_000), opts);
    // Assert
    expect(el.currentTime).toBe(before);
    expect(el.seeks).toEqual([]);
  });

  it('test_videoPool_dispose_empties_every_element', () => {
    // Arrange
    const { idx, derived } = build(['video', 'audio'], [[0, 0, 0, 4_000_000], [1, 0, 0, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: true, fps: 30, maxElements });
    // Act
    pool.dispose();
    // Assert
    expect(created.every((e) => e.src === '' && e.paused)).toBe(true);
    expect(pool.elementCount()).toBe(0);
  });

  it('test_videoPool_a_second_sync_during_a_seek_still_reports_that_seek_as_pending', async () => {
    // Arrange: seeks that finish only when the test says so (a decoder still working)
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const finishers: ((ok: boolean) => void)[] = [];
    const created: FakeEl[] = [];
    const pool = createVideoPool<FakeEl>({
      create: () => {
        const el = new FakeEl();
        created.push(el);
        return el;
      },
      seek: (el, seconds) => {
        el.currentTime = seconds;
        return new Promise<boolean>((resolve) => finishers.push(resolve));
      },
    });
    const opts = { tUs: 1_000_000, playing: false, fps: 30 as const, maxElements: 4 };
    // Act: the first sync starts the seek; the second one (a superseding seek, a re-render) finds the element already on target
    const first = pool.sync(wantedClips(idx, derived, 1_000_000), opts);
    const second = pool.sync(wantedClips(idx, derived, 1_000_000), opts);
    const settledBefore = await Promise.race([Promise.all(second.pending).then(() => 'settled'), Promise.resolve('waiting')]);
    finishers.forEach((finish) => finish(true));
    const settledAfter = await Promise.all(second.pending);
    // Assert: the second call waits for the same seek instead of reporting "nothing to wait for"
    expect(first.pending).toHaveLength(1);
    expect(second.pending).toHaveLength(1);
    expect(settledBefore).toBe('waiting');
    expect(settledAfter).toEqual([true]);
  });

  it('test_videoPool_seek_of_a_clip_that_is_not_drawn_is_not_awaited', async () => {
    // Arrange: an audio-track clip and a hidden-track style clip: no frame will ever be presented for them (an audio-only
    // element never fires requestVideoFrameCallback), so a wait would only run into the timeout (seen in AC-016: 2 s per seek)
    const { idx, derived, clips } = build(['audio', 'video'], [[0, 0, 0, 4_000_000], [1, 0, 0, 4_000_000]]);
    const waited: number[] = [];
    const created: FakeEl[] = [];
    const pool = createVideoPool<FakeEl>({
      create: () => {
        const el = new FakeEl();
        created.push(el);
        return el;
      },
      seek: (el, seconds) => {
        waited.push(seconds);
        el.currentTime = seconds;
        return Promise.resolve(true);
      },
    });
    // Act
    const { pending } = pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements: 4 });
    // Assert: only the video clip's seek went through the frame wait; both elements were moved
    expect(clips).toHaveLength(2);
    expect(pending).toHaveLength(1);
    expect(waited).toHaveLength(1);
    expect(created.map((e) => e.currentTime >= 1)).toEqual([true, true]);
  });

  it('test_videoPool_entry_keeps_the_mediaTime_of_the_last_presented_frame_until_released', () => {
    // Arrange: one clip on screen
    const { idx, derived, clips } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const { pool, created, maxElements } = makePool();
    const { active } = pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements });
    const entry = active.get(clips[0]?.id ?? '');
    // Act
    created[0]?.presentFrame(1.5);
    created[0]?.presentFrame(1.5333);
    // Assert
    expect(entry?.frames).toBe(2);
    expect(entry?.mediaTimeUs).toBeCloseTo(1_533_300, 0);
  });

  it('test_videoPool_entry_has_no_mediaTime_before_the_first_presented_frame', () => {
    // Arrange + Act
    const { idx, derived, clips } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const { pool, maxElements } = makePool();
    const { active } = pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements });
    // Assert
    expect(active.get(clips[0]?.id ?? '')?.mediaTimeUs).toBe(-1);
  });
});
