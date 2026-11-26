// Playhead + transport state. The preview engine (P07) reads it every frame; time is integer microseconds.
import { useSyncExternalStore } from 'react';

export interface PlaybackState {
  playheadUs: number;
  isPlaying: boolean;
}

export function createPlaybackStore() {
  let state: PlaybackState = { playheadUs: 0, isPlaying: false };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<PlaybackState>): void => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  return {
    getState: (): PlaybackState => state,
    seek: (us: number): void => set({ playheadUs: Math.max(0, Math.round(us)) }),
    play: (): void => set({ isPlaying: true }),
    pause: (): void => set({ isPlaying: false }),
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type PlaybackStore = ReturnType<typeof createPlaybackStore>;
export const playbackStore: PlaybackStore = createPlaybackStore();

export function usePlayback<T>(sel: (s: PlaybackState) => T): T {
  return useSyncExternalStore(playbackStore.subscribe, () => sel(playbackStore.getState()));
}
