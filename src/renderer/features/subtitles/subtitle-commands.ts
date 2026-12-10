// Edit commands of the subtitle feature (FR-017, FR-018). One EditCommand = one undo step, so importing 100 cues is one Cmd+Z. They only
// change the draft; the store rejects a result that breaks a constraint (VALIDATION_ERROR: a cue ending at or before its start, a track
// that is not a subtitle track, a timeline past 60 minutes). Times the project file would refuse (not an integer >= 0) throw first.
import type { Draft } from 'immer';
import type { ProjectV1, SubtitleCue, TextStyle } from '@shared/project/project-types';
import { assertTextStyle } from '../../text-rasterizer/text-style-guard';
import type { EditCommand } from '../../state/project-store';
import { alignUs } from '../timeline/commands/timeline-items';

/** A new cue shows for 2 s. */
export const DEFAULT_CUE_DURATION_US = 2_000_000;

export type CueInput = Pick<SubtitleCue, 'startUs' | 'endUs' | 'text'>;
export interface CuePatch {
  text?: string;
  startUs?: number;
  endUs?: number;
}

const assertTimeUs = (n: number): void => {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('cue time');
};

/** Puts the cues of an imported file on `trackId`. Ids from the caller are ignored: nothing from outside is trusted as an id. */
export function importCuesCommand(trackId: string, cues: readonly CueInput[]): EditCommand {
  return {
    label: 'import subtitles',
    run(d: Draft<ProjectV1>): void {
      for (const c of cues) {
        assertTimeUs(c.startUs);
        assertTimeUs(c.endUs);
        d.subtitleCues.push({ id: crypto.randomUUID(), trackId, startUs: c.startUs, endUs: c.endUs, text: c.text });
      }
    },
  };
}

/** New cue of 2 s on `trackId` starting at `atUs` (put on the frame grid). `text` is the visible placeholder. */
export function addCueCommand(trackId: string, atUs: number, text = 'Text'): EditCommand {
  return {
    label: 'add cue',
    run(d: Draft<ProjectV1>): void {
      if (!d.tracks.some((t) => t.id === trackId)) throw new Error('track not found');
      const startUs = Math.max(0, alignUs(d, atUs, [], DEFAULT_CUE_DURATION_US));
      d.subtitleCues.push({ id: crypto.randomUUID(), trackId, startUs, endUs: startUs + DEFAULT_CUE_DURATION_US, text });
    },
  };
}

/**
 * Text and/or times of one cue. A start alone at or past the cue's end MOVES the cue and keeps its duration (owner decision D5); a start
 * inside the cue trims it. An end at or before the start is left to the store, which refuses it (ZERO_LENGTH), as is a cue moved past
 * the 60-minute timeline (TIMELINE_TOO_LONG).
 */
export function updateCueCommand(id: string, patch: CuePatch): EditCommand {
  return {
    label: 'edit cue',
    run(d: Draft<ProjectV1>): void {
      const cue = d.subtitleCues.find((c) => c.id === id);
      if (!cue) throw new Error('cue not found');
      if (patch.startUs !== undefined) assertTimeUs(patch.startUs);
      if (patch.endUs !== undefined) assertTimeUs(patch.endUs);
      const shift = patch.startUs !== undefined && patch.endUs === undefined && patch.startUs >= cue.endUs;
      const endUs = shift && patch.startUs !== undefined ? patch.startUs + (cue.endUs - cue.startUs) : patch.endUs;
      if (endUs !== undefined) assertTimeUs(endUs);
      if (patch.text !== undefined) cue.text = patch.text;
      if (patch.startUs !== undefined) cue.startUs = patch.startUs;
      if (endUs !== undefined) cue.endUs = endUs;
    },
  };
}

export function deleteCueCommand(id: string): EditCommand {
  return {
    label: 'delete cue',
    run(d: Draft<ProjectV1>): void {
      const index = d.subtitleCues.findIndex((c) => c.id === id);
      if (index < 0) throw new Error('cue not found');
      d.subtitleCues.splice(index, 1);
    },
  };
}

/** The style every cue of the track is drawn with (a cue has no style of its own). */
export function setSubtitleStyleCommand(trackId: string, style: TextStyle): EditCommand {
  return {
    label: 'subtitle style',
    run(d: Draft<ProjectV1>): void {
      const track = d.tracks.find((t) => t.id === trackId);
      if (track?.kind !== 'subtitle') throw new Error('subtitle track not found');
      assertTextStyle(style);
      track.subtitleStyle = { ...style };
    },
  };
}
