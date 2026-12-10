// Edit commands of the audio feature (FR-020, FR-022). One EditCommand = one undo step. They only change the draft; the store rejects
// a result that breaks a project constraint (VALIDATION_ERROR, e.g. FADE_TOO_LONG). A gain outside -60..+12 dB is clamped (FR-020);
// a value that is not a gain or not a whole number of microseconds throws before anything changes, and a missing target throws:
// the store reports both as INTERNAL.
import type { Draft } from 'immer';
import { clampGainDb } from '@shared/audio-gain';
import type { ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';

function assertFadeUs(name: string, us: number): void {
  if (!Number.isSafeInteger(us) || us < 0) throw new RangeError(`${name} must be a whole number of microseconds, 0 or more`);
}

/** Gain of one clip in dB (kept in -60..+12). */
export function setClipGainCommand(clipId: string, gainDb: number): EditCommand {
  return {
    label: 'clip gain',
    run(d: Draft<ProjectV1>): void {
      const gain = clampGainDb(gainDb);
      const clip = d.clips.find((c) => c.id === clipId);
      if (!clip) throw new Error('clip not found');
      clip.gainDb = gain;
    },
  };
}

/** Gain of a whole track in dB (kept in -60..+12). It adds to every clip's own gain. */
export function setTrackGainCommand(trackId: string, gainDb: number): EditCommand {
  return {
    label: 'track gain',
    run(d: Draft<ProjectV1>): void {
      const gain = clampGainDb(gainDb);
      const track = d.tracks.find((t) => t.id === trackId);
      if (!track) throw new Error('track not found');
      track.gainDb = gain;
    },
  };
}

/** Audio fade in and/or out of one clip, in microseconds; a field that is left out keeps its value. In + out longer than the clip is the store's FADE_TOO_LONG. */
export function setClipFadesCommand(clipId: string, f: { fadeInUs?: number; fadeOutUs?: number }): EditCommand {
  return {
    label: 'clip fade',
    run(d: Draft<ProjectV1>): void {
      if (f.fadeInUs !== undefined) assertFadeUs('fadeInUs', f.fadeInUs);
      if (f.fadeOutUs !== undefined) assertFadeUs('fadeOutUs', f.fadeOutUs);
      const clip = d.clips.find((c) => c.id === clipId);
      if (!clip) throw new Error('clip not found');
      if (f.fadeInUs !== undefined) clip.fadeInUs = f.fadeInUs;
      if (f.fadeOutUs !== undefined) clip.fadeOutUs = f.fadeOutUs;
    },
  };
}
