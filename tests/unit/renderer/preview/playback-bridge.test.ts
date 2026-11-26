// The bridge between playbackStore and the engine: the store drives the engine (play/pause/seek), the engine writes the
// playhead back. Regression: the engine's own write at the end of playback must not start playback again.
import { describe, expect, it } from 'vitest';
import { connectPlaybackBridge } from '../../../../src/renderer/features/preview/playback-bridge';
import { createPlaybackStore } from '../../../../src/renderer/state/playback-store';

/** Behaves like the preview engine: play() from the end restarts at 0; the end of playback reports time first, then "ended". */
function fakeEngine(durationUs: number) {
  const calls: string[] = [];
  let playing = false;
  let posUs = 0;
  const hooks: { onTime?(us: number): void; onEnded?(): void } = {};
  const engine = {
    calls,
    isPlaying: () => playing,
    play(): void {
      if (playing) return;
      playing = true;
      calls.push('play');
      if (posUs >= durationUs) {
        posUs = 0;
        hooks.onTime?.(0);
      }
    },
    pause(): void {
      if (!playing) return;
      playing = false;
      calls.push('pause');
      hooks.onTime?.(posUs);
    },
    seek(us: number): Promise<void> {
      calls.push(`seek:${us}`);
      posUs = us;
      return Promise.resolve();
    },
    /** The clock reached the end (what the engine's tick does). */
    reachEnd(): void {
      playing = false;
      posUs = durationUs;
      hooks.onTime?.(durationUs);
      hooks.onEnded?.();
    },
    tickTo(us: number): void {
      posUs = us;
      hooks.onTime?.(us);
    },
    hooks,
  };
  return engine;
}

function setup(durationUs = 2_000_000) {
  const store = createPlaybackStore();
  const engine = fakeEngine(durationUs);
  const bridge = connectPlaybackBridge(engine, store);
  engine.hooks.onTime = bridge.onTime;
  engine.hooks.onEnded = bridge.onEnded;
  return { store, engine, bridge };
}

describe('playbackBridge', () => {
  it('test_playbackBridge_engine_end_does_not_restart_playback', () => {
    // Arrange: playing
    const { store, engine } = setup();
    store.play();
    engine.calls.length = 0;
    // Act: the clock reaches the end
    engine.reachEnd();
    // Assert: stopped at the end, nothing asked the engine to play again
    expect(store.getState()).toEqual({ playheadUs: 2_000_000, isPlaying: false });
    expect(engine.calls).toEqual([]);
    expect(engine.isPlaying()).toBe(false);
  });

  it('test_playbackBridge_store_play_and_pause_drive_the_engine', () => {
    // Arrange
    const { store, engine } = setup();
    // Act
    store.play();
    engine.tickTo(500_000);
    store.pause();
    // Assert
    expect(engine.calls).toEqual(['play', 'pause']);
    expect(store.getState()).toEqual({ playheadUs: 500_000, isPlaying: false });
  });

  it('test_playbackBridge_user_seek_reaches_the_engine_but_the_engines_own_time_does_not_echo_back', () => {
    // Arrange
    const { store, engine } = setup();
    store.play();
    engine.calls.length = 0;
    // Act: a ruler scrub, then the engine reports its time moving
    store.seek(1_200_000);
    engine.tickTo(1_233_333);
    // Assert: one seek for the scrub, none for the engine's own tick
    expect(engine.calls).toEqual(['seek:1200000']);
    expect(store.getState().playheadUs).toBe(1_233_333);
  });

  it('test_playbackBridge_markSynced_stops_a_hook_driven_seek_from_being_repeated', () => {
    // Arrange
    const { store, engine, bridge } = setup();
    // Act: the seekAndWait test hook seeks the engine itself, then moves the playhead
    void engine.seek(700_000);
    bridge.markSynced(700_000);
    store.seek(700_000);
    // Assert: still one seek
    expect(engine.calls).toEqual(['seek:700000']);
  });

  it('test_playbackBridge_dispose_stops_listening', () => {
    // Arrange
    const { store, engine, bridge } = setup();
    bridge.dispose();
    // Act
    store.play();
    store.seek(300_000);
    // Assert
    expect(engine.calls).toEqual([]);
  });
});
