// Transport state machine with fakes. Covers the engine findings of the code review: M1 (a seek during the audio resume
// must not leave the engine "playing" with a stopped clock), M2 (a disposed engine is inert), M3 (a failing frame does not
// kill the loop or leak a rejection), M4 (a capture whose frame never arrived is an error, not a stale picture).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarness, settleMicrotasks } from './controller-fakes';

// The renderer tsconfig has no node types; this suite runs under node and needs only these two calls.
declare const process: { on(event: 'unhandledRejection', fn: () => void): void; off(event: 'unhandledRejection', fn: () => void): void };

afterEach(() => vi.restoreAllMocks());

describe('playbackController play and seek (M1)', () => {
  it('test_playbackController_play_runs_the_clock_once_audio_resumed_and_the_frame_settled', async () => {
    // Arrange
    const h = createHarness();
    // Act
    h.controller.play();
    h.resumeGate.resolve();
    await settleMicrotasks();
    // Assert
    expect(h.clock.isRunning()).toBe(true);
    expect(h.pendingFrames()).toBe(1);
  });

  it('test_playbackController_seek_while_play_is_waiting_for_audio_still_starts_the_clock_at_the_seek_target', async () => {
    // Arrange: play() is waiting for AudioContext.resume()
    const h = createHarness();
    h.controller.play();
    // Act: the user clicks the ruler before it resumed, then the resume completes
    const seeked = h.controller.seek(4_000_000);
    h.resumeGate.resolve();
    await seeked;
    await settleMicrotasks();
    // Assert: playing, from the new position, with a running clock and a scheduled frame (not frozen "playing")
    expect(h.controller.isPlaying()).toBe(true);
    expect(h.clock.isRunning()).toBe(true);
    expect(h.clock.nowUs()).toBe(4_000_000);
    expect(h.pendingFrames()).toBe(1);
  });

  it('test_playbackController_seek_while_running_restarts_the_clock_at_the_new_position', async () => {
    // Arrange
    const h = createHarness();
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    // Act
    await h.controller.seek(7_000_000);
    // Assert
    expect(h.clock.isRunning()).toBe(true);
    expect(h.clock.nowUs()).toBe(7_000_000);
  });

  it('test_playbackController_pause_after_a_seek_during_resume_keeps_the_clock_stopped', async () => {
    // Arrange
    const h = createHarness();
    h.controller.play();
    const seeked = h.controller.seek(4_000_000);
    // Act
    h.controller.pause();
    h.resumeGate.resolve();
    await seeked;
    await settleMicrotasks();
    // Assert
    expect(h.controller.isPlaying()).toBe(false);
    expect(h.clock.isRunning()).toBe(false);
  });
});

describe('playbackController dispose (M2)', () => {
  it('test_playbackController_dispose_while_audio_resumes_never_syncs_the_pool_afterwards', async () => {
    // Arrange
    const h = createHarness();
    h.controller.play();
    // Act
    h.controller.dispose();
    h.resumeGate.resolve();
    await settleMicrotasks();
    // Assert: no element or audio node can be created by a step that outlived the engine
    expect(h.syncCalls).toEqual([]);
    expect(h.clock.isRunning()).toBe(false);
  });

  it('test_playbackController_seek_play_and_capture_after_dispose_do_nothing', async () => {
    // Arrange
    const h = createHarness();
    h.controller.dispose();
    // Act
    await h.controller.seek(1_000_000);
    h.controller.play();
    await expect(h.controller.captureFrame(0, 1920, 1080)).rejects.toThrow('PREVIEW_DISPOSED');
    // Assert
    expect(h.syncCalls).toEqual([]);
    expect(h.controller.isPlaying()).toBe(false);
  });

  it('test_playbackController_refresh_after_dispose_does_not_sync', async () => {
    // Arrange
    const h = createHarness();
    h.controller.dispose();
    // Act
    h.controller.refresh();
    await settleMicrotasks();
    // Assert
    expect(h.syncCalls).toEqual([]);
  });
});

describe('playbackController frame loop errors (M3)', () => {
  async function playing() {
    const h = createHarness();
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    h.syncCalls.length = 0;
    return h;
  }

  it('test_playbackController_tick_with_a_throwing_sync_keeps_the_loop_alive_and_reports_a_code', async () => {
    // Arrange
    const h = await playing();
    h.behave.syncThrows = true;
    h.clock.setNow(1_000_000);
    // Act
    expect(() => h.frame()).not.toThrow();
    // Assert: the next frame is scheduled, the failure is counted and reported by code only
    expect(h.pendingFrames()).toBe(1);
    expect(h.controller.renderErrors()).toBe(1);
    expect(h.reports).toEqual(['PREVIEW_FRAME_FAILED']);
    expect(h.controller.isPlaying()).toBe(true);
  });

  it('test_playbackController_a_rejected_draw_is_contained_and_counted', async () => {
    // Arrange
    const h = await playing();
    h.behave.drawRejects = true;
    h.clock.setNow(1_000_000);
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    // Act
    h.frame();
    await settleMicrotasks();
    await settleMicrotasks();
    process.off('unhandledRejection', unhandled);
    // Assert
    expect(unhandled).not.toHaveBeenCalled();
    expect(h.controller.renderErrors()).toBe(1);
    expect(h.pendingFrames()).toBe(1);
  });

  it('test_playbackController_recovery_resets_the_failure_streak', async () => {
    // Arrange
    const h = await playing();
    h.behave.syncThrows = true;
    for (let i = 0; i < 100; i++) h.frame();
    // Act: the failure goes away, then 100 more failures after a good frame
    h.behave.syncThrows = false;
    h.frame();
    await settleMicrotasks(); // the good frame's draw resolves: the streak is reset
    h.behave.syncThrows = true;
    for (let i = 0; i < 100; i++) h.frame();
    // Assert: 100 + 100 failures with a good frame in between is not a persistent failure
    expect(h.controller.isPlaying()).toBe(true);
    expect(h.ended).toEqual([]);
  });

  it('test_playbackController_persistent_failure_stops_playback_cleanly_and_tells_the_ui', async () => {
    // Arrange
    const h = await playing();
    h.behave.syncThrows = true;
    h.clock.setNow(2_000_000);
    // Act
    for (let i = 0; i < 130 && h.controller.isPlaying(); i++) h.frame();
    // Assert: stopped (no loop, no running clock), position kept, UI told through onEnded, one code per kind
    expect(h.controller.isPlaying()).toBe(false);
    expect(h.clock.isRunning()).toBe(false);
    expect(h.pendingFrames()).toBe(0);
    expect(h.controller.getTimeUs()).toBe(2_000_000);
    expect(h.ended).toEqual([1]);
    expect([...new Set(h.reports)]).toEqual(['PREVIEW_FRAME_FAILED', 'PREVIEW_RENDER_FAILED']); // the engine's reporter logs each code once
    expect(h.reports.filter((c) => c === 'PREVIEW_RENDER_FAILED')).toHaveLength(1);
  });
});

describe('playbackController context that never restores (R-5)', () => {
  async function playing() {
    const h = createHarness();
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    return h;
  }

  it('test_playbackController_context_lost_for_120_frames_stops_playback_cleanly_and_reports_codes', async () => {
    // Arrange: the GL context is lost and never comes back; draw() answers false, it does not reject
    const h = await playing();
    h.behave.lost = true;
    h.clock.setNow(3_000_000);
    // Act
    for (let i = 0; i < 130 && h.controller.isPlaying(); i++) {
      h.frame();
      await settleMicrotasks();
    }
    // Assert: playback stopped instead of running over a black canvas; the UI was told; the position is kept
    expect(h.controller.isPlaying()).toBe(false);
    expect(h.clock.isRunning()).toBe(false);
    expect(h.pendingFrames()).toBe(0);
    expect(h.controller.getTimeUs()).toBe(3_000_000);
    expect(h.ended).toEqual([1]);
    expect([...new Set(h.reports)]).toEqual(['PREVIEW_GL_LOST', 'PREVIEW_RENDER_FAILED']);
  });

  it('test_playbackController_context_restored_before_the_limit_keeps_playing_and_resets_the_streak', async () => {
    // Arrange: lost for 100 frames, then restored, then lost for another 100
    const h = await playing();
    h.behave.lost = true;
    for (let i = 0; i < 100; i++) h.frame();
    // Act
    h.behave.lost = false;
    h.frame();
    await settleMicrotasks(); // the first good draw resolves
    h.behave.lost = true;
    for (let i = 0; i < 100; i++) h.frame();
    // Assert
    expect(h.controller.isPlaying()).toBe(true);
    expect(h.ended).toEqual([]);
  });

  it('test_playbackController_lost_context_still_syncs_the_pool_so_audio_and_clips_keep_following_the_clock', async () => {
    // Arrange
    const h = await playing();
    h.behave.lost = true;
    h.syncCalls.length = 0;
    h.clock.setNow(1_000_000);
    // Act
    h.frame();
    // Assert
    expect(h.syncCalls).toEqual([1_000_000]);
  });
});

describe('playbackController frame statistics (AC-015 counter)', () => {
  it('test_playbackController_stats_count_the_content_time_of_each_drawn_frame_not_the_clock_reading', async () => {
    // Arrange: playing; every animation frame draws one new video frame whose content time is on the 30 fps grid
    const h = createHarness();
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    // Act: the clock reads 4 ms late (quantised), the content times do not
    for (let k = 0; k <= 60; k++) {
      h.clock.setNow(Math.round((k * 1_000_000) / 30) + 4_000);
      h.behave.contentUs = [(k * 1_000_000) / 30];
      h.frame();
      await settleMicrotasks();
    }
    // Assert: 60 slots, each with its own frame
    expect(h.stats.snapshot()).toMatchObject({ presented: 60, dropped: 0 });
  });
});

describe('playbackController captureFrame (M4)', () => {
  it('test_playbackController_capture_whose_frame_never_arrives_retries_once_then_throws_timeout', async () => {
    // Arrange: the seek's frame is reported "not ready" every time
    const h = createHarness();
    h.behave.pending = () => [Promise.resolve(false)];
    // Act
    const result = h.controller.captureFrame(1_000_000, 1920, 1080);
    // Assert
    await expect(result).rejects.toThrow('PREVIEW_FRAME_TIMEOUT');
    expect(h.syncCalls).toEqual([1_000_000, 1_000_000]); // pause() is a no-op when idle: exactly two attempts
  });

  it('test_playbackController_capture_succeeds_when_the_retry_gets_the_frame', async () => {
    // Arrange: first attempt not ready, second ready
    const h = createHarness();
    let attempt = 0;
    h.behave.pending = () => [Promise.resolve(++attempt > 1)];
    // Act
    const png = await h.controller.captureFrame(1_000_000, 1920, 1080);
    // Assert
    expect(png).toMatch(/^data:image\/png/);
    expect(attempt).toBe(2);
  });

  it('test_playbackController_capture_with_a_ready_frame_syncs_once', async () => {
    // Arrange
    const h = createHarness();
    // Act
    await h.controller.captureFrame(1_000_000, 1920, 1080);
    // Assert
    expect(h.syncCalls).toEqual([1_000_000]);
  });
});
