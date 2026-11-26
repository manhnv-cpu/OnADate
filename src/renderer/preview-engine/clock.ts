// Master clock of the preview. While playing, timeline time is derived from the audio clock (AudioContext.currentTime);
// <video> elements follow it and are corrected only when they drift by more than one frame. The correction is a hard seek:
// changing playbackRate to chase the clock makes the decoder drop frames (P00 spike, wave 2A finding 3).
import type { Fps } from '@shared/time';

const US_PER_SECOND = 1_000_000;

export type ResyncDecision = 'none' | 'resync';

/** `resync` when the video is more than one project frame away from where the audio clock says it should be. */
export function videoResyncDecision(videoUs: number, expectedUs: number, fps: Fps): ResyncDecision {
  return Math.abs(videoUs - expectedUs) > US_PER_SECOND / fps ? 'resync' : 'none';
}

export interface PlaybackClock {
  /** Begin counting from `atUs` (timeline microseconds). */
  start(atUs: number): void;
  /** Freeze at the current position and return it. */
  stop(): number;
  /** Move to `us`; keeps running if it was running. */
  seek(us: number): void;
  nowUs(): number;
  isRunning(): boolean;
}

/** `source` returns monotonic seconds (AudioContext.currentTime). */
export function createPlaybackClock(source: () => number): PlaybackClock {
  let running = false;
  let anchorUs = 0;
  let anchorSource = 0;
  const nowUs = (): number => (running ? anchorUs + Math.round((source() - anchorSource) * US_PER_SECOND) : anchorUs);
  return {
    start(atUs) {
      anchorUs = atUs;
      anchorSource = source();
      running = true;
    },
    stop() {
      anchorUs = nowUs();
      running = false;
      return anchorUs;
    },
    seek(us) {
      anchorUs = us;
      anchorSource = source();
    },
    nowUs,
    isRunning: () => running,
  };
}
