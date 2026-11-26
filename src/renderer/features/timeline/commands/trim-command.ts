import type { Draft } from 'immer';
import type { ProjectV1 } from '@shared/project/project-types';
import { clipEndUs } from '@shared/project/timeline-index';
import { frameToUs } from '@shared/time';
import type { EditCommand } from '../../../state/project-store';
import { alignUs } from './timeline-items';
import type { ItemRef } from './timeline-items';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Moves one edge of an item to `newEdgeUs` (a timeline position). Bounds: 0 <= in < out <= asset duration for clips,
 * start >= 0 for text and cues, and at least one frame left (never zero length). Running into a neighbour is not
 * clamped here: the store rejects it (CLIP_OVERLAP), the drag UI clamps to the neighbour before it commits.
 */
export function trimItemCommand(ref: ItemRef, edge: 'start' | 'end', newEdgeUs: number): EditCommand {
  return {
    label: `trim ${ref.kind} ${edge}`,
    run(d: Draft<ProjectV1>): void {
      const minUs = frameToUs(1, d.settings.fps);
      const at = alignUs(d, newEdgeUs, [ref]);
      if (ref.kind === 'clip') {
        const c = d.clips.find((x) => x.id === ref.id);
        if (!c) throw new Error('item not found');
        const assetUs = d.assets.find((a) => a.id === c.assetId)?.probe.durationUs ?? c.sourceOutUs;
        if (edge === 'start') {
          const edgeUs = clamp(at, Math.max(0, c.timelineStartUs - c.sourceInUs), clipEndUs(c) - minUs);
          c.sourceInUs += edgeUs - c.timelineStartUs;
          c.timelineStartUs = edgeUs;
        } else {
          const edgeUs = clamp(at, c.timelineStartUs + minUs, c.timelineStartUs + (assetUs - c.sourceInUs));
          c.sourceOutUs = c.sourceInUs + (edgeUs - c.timelineStartUs);
        }
        return;
      }
      const item = ref.kind === 'textOverlay' ? d.textOverlays.find((x) => x.id === ref.id) : d.subtitleCues.find((x) => x.id === ref.id);
      if (!item) throw new Error('item not found');
      const start = 'timelineStartUs' in item ? item.timelineStartUs : item.startUs;
      const end = 'durationUs' in item ? start + item.durationUs : item.endUs;
      const edgeUs = edge === 'start' ? clamp(at, 0, end - minUs) : Math.max(at, start + minUs);
      const [newStart, newEnd] = edge === 'start' ? [edgeUs, end] : [start, edgeUs];
      if ('timelineStartUs' in item) {
        item.timelineStartUs = newStart;
        item.durationUs = newEnd - newStart;
      } else {
        item.startUs = newStart;
        item.endUs = newEnd;
      }
    },
  };
}
