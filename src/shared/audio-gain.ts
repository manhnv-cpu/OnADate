// The ONE gain/fade formula of the app (FR-020, FR-022): the export graph (stages/audio-gain-stage.ts) and the preview
// (preview-engine/audio/audio-gain-plan.ts) both call it, so what you hear while editing is what the file contains.
// Gain is in dB in the project, linear in the graph. Fades are linear ramps (FFmpeg `afade curve=tri`), clip gain and track gain add in dB.
import type { Clip, Track } from './project/project-types';

export const GAIN_DB_MIN = -60;
export const GAIN_DB_MAX = 12;

/** Puts a gain into [-60, +12] dB (the project's range). NaN is a programming error, not a gain. */
export function clampGainDb(db: number): number {
  if (Number.isNaN(db)) throw new RangeError('gain is not a number');
  return Math.min(GAIN_DB_MAX, Math.max(GAIN_DB_MIN, db));
}

export function dbToLinear(db: number): number {
  return 10 ** (db / 20);
}

/** Clip gain plus track gain, each kept in range first. May reach +24 dB: no limiter (known limit of the MVP). */
export function clipTotalGainDb(clip: Clip, track: Track): number {
  return clampGainDb(clip.gainDb) + clampGainDb(track.gainDb);
}

/** 0..1 fade multiplier `offsetUs` into a clip of `durUs`: min(1, in-ramp, out-ramp). A fade of 0 contributes 1. */
export function fadeEnvelope(fadeInUs: number, fadeOutUs: number, durUs: number, offsetUs: number): number {
  const rampIn = fadeInUs > 0 ? offsetUs / fadeInUs : 1;
  const rampOut = fadeOutUs > 0 ? (durUs - offsetUs) / fadeOutUs : 1;
  return Math.min(1, Math.max(0, Math.min(rampIn, rampOut)));
}

/** Linear gain of `clip` on `track`, `offsetUs` after the clip starts on the timeline. */
export function clipLinearGain(clip: Clip, track: Track, offsetUs: number, durUs: number): number {
  return dbToLinear(clipTotalGainDb(clip, track)) * fadeEnvelope(clip.fadeInUs, clip.fadeOutUs, durUs, offsetUs);
}
