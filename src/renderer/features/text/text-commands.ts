// Edit commands of the text feature (FR-014, FR-015). One EditCommand = one undo step. They only change the draft; the store
// rejects a result that breaks a project constraint (VALIDATION_ERROR, e.g. a text on a track that is not a text track). Values the
// project file would refuse (style, position) throw here, before anything changes. A missing target throws, which apply reports as INTERNAL.
import type { Draft } from 'immer';
import type { ProjectV1, TextOverlay, TextStyle } from '@shared/project/project-types';
import { DEFAULT_TEXT_STYLE } from '../../text-rasterizer/default-styles';
import { assertTextPosition, assertTextStyle } from '../../text-rasterizer/text-style-guard';
import type { EditCommand } from '../../state/project-store';
import { alignUs } from '../timeline/commands/timeline-items';

/** A new text shows for 2 s (FR-014). */
export const DEFAULT_TEXT_DURATION_US = 2_000_000;

export interface TextOverlayPatch {
  text?: string;
  style?: Partial<TextStyle>;
  position?: Partial<TextOverlay['position']>;
}

/** New text on `trackId` starting at `atUs` (put on the frame grid), default style, centred. `text` is the visible placeholder. */
export function addTextOverlayCommand(trackId: string, atUs: number, text = 'Text'): EditCommand {
  return {
    label: 'add text',
    run(d: Draft<ProjectV1>): void {
      if (!d.tracks.some((t) => t.id === trackId)) throw new Error('track not found');
      d.textOverlays.push({
        id: crypto.randomUUID(),
        trackId,
        timelineStartUs: Math.max(0, alignUs(d, atUs, [], DEFAULT_TEXT_DURATION_US)),
        durationUs: DEFAULT_TEXT_DURATION_US,
        text,
        style: { ...DEFAULT_TEXT_STYLE },
        position: { x: 0.5, y: 0.5, anchor: 'center' },
      });
    },
  };
}

/** Changes the text, some style fields and/or the position of one overlay. Time and track are the timeline's (move, trim). */
export function updateTextOverlayCommand(id: string, patch: TextOverlayPatch): EditCommand {
  return {
    label: 'edit text',
    run(d: Draft<ProjectV1>): void {
      const o = d.textOverlays.find((x) => x.id === id);
      if (!o) throw new Error('text not found');
      const style: TextStyle = { ...o.style, ...patch.style };
      const position: TextOverlay['position'] = { ...o.position, ...patch.position };
      assertTextStyle(style);
      assertTextPosition(position);
      if (patch.text !== undefined) o.text = patch.text;
      Object.assign(o.style, style); // field by field: a field that did not change makes no patch
      Object.assign(o.position, position);
    },
  };
}
