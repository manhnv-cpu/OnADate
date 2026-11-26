// Bridge between playbackStore and the preview engine. The store (transport buttons, keys, ruler scrub) drives the engine;
// the engine writes the playhead back while it plays. Writes made by the engine itself are not user input: they must not be
// answered with a seek or a play/pause (an end-of-playback write once restarted playback).
import type { PlaybackStore } from '../../state/playback-store';

export interface BridgedEngine {
  isPlaying(): boolean;
  play(): void;
  pause(): void;
  seek(us: number): Promise<void>;
}

export function connectPlaybackBridge(engine: BridgedEngine, store: PlaybackStore) {
  let synced = store.getState().playheadUs;
  let writing = false;
  const write = (fn: () => void): void => {
    writing = true;
    try {
      fn();
    } finally {
      writing = false;
    }
  };
  const unsubscribe = store.subscribe(() => {
    if (writing) return;
    const s = store.getState();
    if (s.playheadUs !== synced) {
      synced = s.playheadUs;
      void engine.seek(s.playheadUs);
    }
    if (s.isPlaying && !engine.isPlaying()) engine.play();
    else if (!s.isPlaying && engine.isPlaying()) engine.pause();
  });
  return {
    /** The engine's playhead (during playback and when it stops). */
    onTime(us: number): void {
      synced = us;
      write(() => store.seek(us));
    },
    onEnded(): void {
      write(() => store.pause());
    },
    /** The store is about to receive `us` from code that already moved the engine (the seekAndWait test hook). */
    markSynced(us: number): void {
      synced = us;
    },
    dispose: unsubscribe,
  };
}
