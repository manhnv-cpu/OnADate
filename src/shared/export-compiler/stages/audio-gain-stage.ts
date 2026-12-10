// Gain and fades of one clip in the audio pass (FR-020, FR-022). Values are linear factors and seconds, never "-6dB": the filter
// validator only takes numbers (S-01). The formula is src/shared/audio-gain.ts, the same one the preview uses. The clip's input is
// already cut to its window and its timestamps start at 0 (audio-chain.ts), so `st` is relative to the clip start.
import type { Clip, Track } from '../../project/project-types';
import { clipTotalGainDb, dbToLinear } from '../../audio-gain';
import { usToFfmpegTime } from '../../time';

/** `durUs` is the clip's length on the export frame grid, so the fade-out ends where the clip's audio ends. */
export function audioGainFilters(clip: Clip, track: Track, durUs: number): string[] {
  for (const [name, value] of [['fadeInUs', clip.fadeInUs], ['fadeOutUs', clip.fadeOutUs], ['durUs', durUs]] as const) {
    if (!Number.isFinite(value)) throw new RangeError(`${name} is not a finite number`);
  }
  const filters: string[] = [];
  const db = clipTotalGainDb(clip, track); // throws RangeError on NaN
  if (db !== 0) filters.push(`volume=volume=${dbToLinear(db).toFixed(6)}`);
  const fadeIn = Math.min(Math.max(0, clip.fadeInUs), durUs);
  if (fadeIn > 0) filters.push(`afade=t=in:st=${usToFfmpegTime(0)}:d=${usToFfmpegTime(fadeIn)}:curve=tri`);
  const fadeOut = Math.min(Math.max(0, clip.fadeOutUs), durUs);
  if (fadeOut > 0) filters.push(`afade=t=out:st=${usToFfmpegTime(durUs - fadeOut)}:d=${usToFfmpegTime(fadeOut)}:curve=tri`);
  return filters;
}
