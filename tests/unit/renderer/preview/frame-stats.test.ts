// Preview statistics (AC-015): a slot of the frame grid is presented when EVERY wanted video layer (clip id) got new content in
// it. Frames count in the slot of their own content time, not of the 5.33 ms-step audio clock (fix round 2); a gap (nothing
// wanted) is idle, a wanted layer without content is a drop.
import { describe, expect, it } from 'vitest';
import { createFrameStats } from '../../../../src/renderer/preview-engine/frame-stats';
import type { FreshFrame } from '../../../../src/renderer/preview-engine/frame-stats';

const RAF_US = 16_667; // 60 Hz display
const FRAME_US = 1_000_000 / 30;
const CLOCK_STEP_US = 5_333; // AudioContext.currentTime: 256 frames at 48 kHz
const fresh = (clipId: string, contentUs: number): FreshFrame => ({ clipId, contentUs });

/**
 * `seconds` of 60 Hz animation frames over the given layers; layer k-th frame has content time offsetUs + k/30 s and is new
 * on the first tick at or after it. `skip` lists, per layer, the frame numbers that never reached the screen.
 */
function play(seconds: number, offsetUs: number, skip: Readonly<Record<string, ReadonlySet<number>>> = {}, layers: readonly string[] = ['a']) {
  const stats = createFrameStats(30);
  stats.start(0);
  const next = new Map(layers.map((id) => [id, 0]));
  const ticks = Math.floor((seconds * 1_000_000) / RAF_US);
  for (let i = 0; i <= ticks; i++) {
    const wall = i * RAF_US + offsetUs;
    const clock = Math.floor(wall / CLOCK_STEP_US) * CLOCK_STEP_US;
    const content: FreshFrame[] = [];
    for (const id of layers) {
      let n = next.get(id) ?? 0;
      while (offsetUs + n * FRAME_US <= wall) {
        if (!skip[id]?.has(n)) content.push(fresh(id, offsetUs + n * FRAME_US));
        n += 1;
      }
      next.set(id, n);
    }
    stats.tick(clock, content, layers);
  }
  return stats.snapshot();
}

describe('frameStats', () => {
  it('test_frameStats_steady_30fps_content_on_a_60hz_display_drops_nothing', () => {
    // Arrange + Act: 2 s, a new content frame on every second tick
    const s = play(2, 0);
    // Assert
    expect(s.dropped).toBe(0);
    expect(s.presented).toBeGreaterThanOrEqual(59);
    expect(s.fps).toBeGreaterThan(29);
    expect(s.fps).toBeLessThan(31);
  });

  it('test_frameStats_fresh_frames_at_slot_edge_with_quantised_audio_clock_reports_no_drops', () => {
    // Arrange: the video grid starts 2 ms and 5 ms off the slot grid (the offsets that gave 449 drops with the clock-based count)
    for (const offsetUs of [2_000, 5_000]) {
      // Act: 60 s
      const s = play(60, offsetUs);
      // Assert: no frame was lost, so (almost) nothing is reported as dropped
      expect(s.dropped).toBeLessThanOrEqual(1);
    }
  });

  it('test_frameStats_phase_of_the_video_against_the_slot_grid_does_not_matter', () => {
    // Arrange + Act: sweep the start phase over one slot, 0 to 33 ms in 1 ms steps
    const dropped: number[] = [];
    for (let ms = 0; ms <= 33; ms++) dropped.push(play(10, ms * 1_000).dropped);
    // Assert: every phase reports (almost) no drops
    expect(Math.max(...dropped)).toBeLessThanOrEqual(1);
  });

  it('test_frameStats_real_gap_of_missing_frames_still_counts_as_dropped', () => {
    // Arrange: frames 100, 101 and 102 never reached the screen
    const missing = new Set([100, 101, 102]);
    // Act
    const s = play(10, 3_000, { a: missing });
    // Assert: exactly the three missing slots, whatever the clock quantisation does
    expect(s.dropped).toBe(3);
  });

  it('test_frameStats_real_gap_is_counted_for_every_start_phase', () => {
    // Arrange + Act: the same gap at 0..33 ms phases
    const dropped = Array.from({ length: 34 }, (_, ms) => play(10, ms * 1_000, { a: new Set([200, 201]) }).dropped);
    // Assert: the 2 missing slots at every phase (a phase of 32.4 ms or more also leaves slot 0 empty in this model, hence up to 3)
    expect(Math.min(...dropped)).toBe(2);
    expect(Math.max(...dropped)).toBeLessThanOrEqual(3);
  });

  it('test_frameStats_two_layers_updating_in_the_same_slot_count_once', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    // Act: three content frames per layer inside every slot (a 60/90 fps source), two layers
    for (let i = 0; i <= 90; i++) stats.tick(i * 11_111, [fresh('a', i * 11_111), fresh('b', i * 11_111)], ['a', 'b']);
    const s = stats.snapshot();
    // Assert: ~1 s of timeline = ~30 slots, not ~90 or ~180
    expect(s.presented).toBeLessThanOrEqual(31);
    expect(s.dropped).toBe(0);
  });

  it('test_frameStats_one_of_two_tracks_stalled_for_four_frames_counts_four_dropped', () => {
    // Arrange: both tracks wanted; b loses frames 100..103 while a keeps updating (code review M-2)
    const stalled = new Set([100, 101, 102, 103]);
    // Act
    const s = play(10, 3_000, { b: stalled }, ['a', 'b']);
    // Assert: a slot is presented only when every wanted layer updated; a's updates must not hide b's stall
    expect(s.dropped).toBe(4);
  });

  it('test_frameStats_one_track_stalled_for_the_whole_run_reports_every_slot_dropped', () => {
    // Arrange + Act: 1 s, track a updates in every slot, track b never does
    const stats = createFrameStats(30);
    stats.start(0);
    for (let i = 0; i <= 60; i++) stats.tick(i * RAF_US, i % 2 === 0 ? [fresh('a', i * RAF_US)] : [], ['a', 'b']);
    // Assert
    expect(stats.snapshot()).toMatchObject({ presented: 0, dropped: 30 });
  });

  it('test_frameStats_a_layer_that_is_wanted_only_in_some_slots_is_judged_only_there', () => {
    // Arrange: track b has a clip from 0.5 s on; before that only track a is wanted
    const stats = createFrameStats(30);
    stats.start(0);
    // Act: 30 slots, new content for every wanted layer in every slot
    for (let k = 0; k <= 30; k++) {
      const us = k * FRAME_US + 1_000;
      const wanted = k < 15 ? ['a'] : ['a', 'b'];
      stats.tick(us, wanted.map((id) => fresh(id, k * FRAME_US)), wanted);
    }
    // Assert
    expect(stats.snapshot().dropped).toBe(0);
  });

  it('test_frameStats_frames_exactly_on_slot_edges_for_10s_report_no_drops', () => {
    // Arrange: frame k is at k/30 s, the clock reads 1 ms later; float division puts some just below the slot edge and only
    // SLOT_EDGE_BIAS_US keeps them in their slot (code review M-3: bias 0 gave 9 false drops)
    const stats = createFrameStats(30);
    stats.start(0);
    // Act
    for (let k = 0; k <= 300; k++) {
      const contentUs = (k * 1_000_000) / 30;
      stats.tick(contentUs + 1_000, [fresh('a', contentUs)], ['a']);
    }
    // Assert
    expect(stats.snapshot().dropped).toBe(0);
  });

  it('test_frameStats_gap_with_nothing_on_screen_is_idle_not_dropped', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    // Act: 2 s of animation frames with no layer at all
    for (let i = 0; i <= 120; i++) stats.tick(i * RAF_US, [], []);
    // Assert
    expect(stats.snapshot().dropped).toBe(0);
  });

  it('test_frameStats_ticks_without_content_are_not_presented_frames', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    // Act: the picture is on screen but no frame arrived for 1 s
    for (let i = 0; i <= 60; i++) stats.tick(i * RAF_US, [], ['a']);
    // Assert
    expect(stats.snapshot()).toMatchObject({ presented: 0, dropped: 30 }); // 60 ticks of 16.667 ms = 30 slots
  });

  it('test_frameStats_a_failed_frame_in_a_gap_still_counts_as_dropped', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    // Act: 1 s of animation frames that all failed (nothing wanted at that time, but the draw itself broke)
    for (let i = 0; i <= 60; i++) stats.miss(i * RAF_US);
    // Assert
    expect(stats.snapshot()).toMatchObject({ presented: 0, dropped: 30 });
  });

  it('test_frameStats_seek_while_playing_is_not_counted_as_dropped_frames', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    for (let i = 0; i <= 60; i++) stats.tick(i * RAF_US, i % 2 === 0 ? [fresh('a', i * RAF_US)] : [], ['a']);
    // Act: jump 30 s ahead, keep playing
    stats.discontinuity(30_000_000);
    for (let i = 0; i <= 60; i++) stats.tick(30_000_000 + i * RAF_US, i % 2 === 0 ? [fresh('a', 30_000_000 + i * RAF_US)] : [], ['a']);
    // Assert
    expect(stats.snapshot().dropped).toBe(0);
  });

  it('test_frameStats_stop_freezes_the_numbers_and_start_begins_a_new_window', () => {
    // Arrange
    const stats = createFrameStats(30);
    stats.start(0);
    for (let i = 0; i <= 60; i++) stats.tick(i * RAF_US, i % 2 === 0 ? [fresh('a', i * RAF_US)] : [], ['a']);
    stats.stop();
    const frozen = stats.snapshot();
    // Act
    stats.tick(5_000_000, [fresh('a', 5_000_000)], ['a']); // ignored: not running
    const afterStop = stats.snapshot();
    stats.start(5_000_000);
    // Assert
    expect(afterStop).toEqual(frozen);
    expect(stats.snapshot()).toEqual({ fps: 0, presented: 0, dropped: 0 });
  });
});
