// Clip edges on the frame grid (PM ruling P05; docs/TECHNICAL_DESIGN.md "Snap"). The timeline may leave an edge 1 us off the
// grid; export rounds start and end to frame INDEXES and takes the difference, so neighbours never gap or overlap.
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import { clipEndUs } from '../project/timeline-index';
import type { Clip } from '../project/project-types';
import { frameToUs, snapToFrameUs, usToFrame } from '../time';
import type { Fps } from '../time';

export interface GridClip {
  startUs: number;
  inUs: number;
  durUs: number;
}

/** `endF <= startF` (a clip shorter than half a frame) is a VALIDATION_ERROR: it would not produce a single frame. */
export function clipOnFrameGrid(c: Clip, fps: Fps): Result<GridClip> {
  const startF = usToFrame(c.timelineStartUs, fps);
  const endF = usToFrame(clipEndUs(c), fps);
  if (endF <= startF) return fail('VALIDATION_ERROR', 'A clip is too short to export', { reason: 'clip-too-short' });
  return ok({ startUs: frameToUs(startF, fps), inUs: snapToFrameUs(c.sourceInUs, fps), durUs: frameToUs(endF, fps) - frameToUs(startF, fps) });
}
