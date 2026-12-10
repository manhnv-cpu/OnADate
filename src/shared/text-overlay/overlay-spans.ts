// Which text overlay / subtitle cue is on screen in which frames (ADR-005 D3). Pure. The export compiler (overlay-stage.ts) and the
// preview (10b) both ask THIS function, so the two sides cannot disagree about a frame.
// Rule: item i shows at frame k when usToFrame(start) <= k < usToFrame(end). Overlapping cues: the one that starts latest shows
// (ties: the one listed later, the same answer as `activeItemsAt`). Data stays in microseconds (AC-018); only this lookup rounds.
import type { ProjectV1 } from '../project/project-types';
import { buildTimelineIndex, timelineDurationUs } from '../project/timeline-index';
import type { TimelineIndex } from '../project/timeline-index';
import { usToFrame } from '../time';
import type { Fps } from '../time';

export interface OverlaySpan {
  kind: 'textOverlay' | 'subtitleCue';
  id: string;
  /** First frame the item shows in, inclusive, on the project frame grid (not window-local). */
  f0: number;
  /** One past the last frame. */
  f1: number;
}

/** False for text that draws nothing: empty, whitespace, or only zero-width characters. Such an item gets no raster and no input. */
export function hasVisibleText(text: string): boolean {
  return text.replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '').length > 0;
}

interface Candidate {
  id: string;
  f0: number;
  f1: number;
}

function textSpans(idx: TimelineIndex, fps: Fps, startF: number, endF: number): OverlaySpan[] {
  const order = (trackId: string): number => idx.trackById.get(trackId)?.order ?? 0;
  return idx.textLane.items
    .filter((o) => hasVisibleText(o.text))
    .map((o) => ({ o, f0: Math.max(startF, usToFrame(o.timelineStartUs, fps)), f1: Math.min(endF, usToFrame(o.timelineStartUs + o.durationUs, fps)) }))
    .filter((x) => x.f1 > x.f0)
    .sort((a, b) => order(a.o.trackId) - order(b.o.trackId)) // stable: same track keeps start order, later is drawn on top
    .map((x) => ({ kind: 'textOverlay' as const, id: x.o.id, f0: x.f0, f1: x.f1 }));
}

/**
 * Sweep over the cue edges. Cues arrive sorted by start, so each cue that begins is the latest-starting one so far: a stack holds the
 * cues that have begun, and the top (after dropping the ended ones) is the cue on screen.
 */
function cueSpans(idx: TimelineIndex, fps: Fps, startF: number, endF: number): OverlaySpan[] {
  const cues: Candidate[] = idx.subtitleLane.items
    .filter((c) => hasVisibleText(c.text))
    .map((c) => ({ id: c.id, f0: Math.max(startF, usToFrame(c.startUs, fps)), f1: Math.min(endF, usToFrame(c.endUs, fps)) }))
    .filter((c) => c.f1 > c.f0);
  const edges = [...new Set(cues.flatMap((c) => [c.f0, c.f1]))].sort((a, b) => a - b);
  const spans: OverlaySpan[] = [];
  const stack: Candidate[] = [];
  let next = 0;
  edges.forEach((edge, i) => {
    for (let cue = cues[next]; cue !== undefined && cue.f0 <= edge; cue = cues[next]) {
      stack.push(cue);
      next += 1;
    }
    while (stack.length > 0 && (stack[stack.length - 1]?.f1 ?? 0) <= edge) stack.pop();
    const top = stack[stack.length - 1];
    const to = edges[i + 1];
    if (top === undefined || to === undefined) return;
    const last = spans[spans.length - 1];
    if (last && last.id === top.id && last.f1 === edge) last.f1 = to;
    else spans.push({ kind: 'subtitleCue', id: top.id, f0: edge, f1: to });
  });
  return spans;
}

/**
 * Every stretch of frames [startF, endF) in which an item shows, clipped to the window: text overlays first (by track order, later
 * on top), then cues (they are drawn above all text). A cue that is hidden for a while and shows again gives two spans.
 */
export function overlaySpansIn(idx: TimelineIndex, fps: Fps, startF: number, endF: number, withCues: boolean): OverlaySpan[] {
  return [...textSpans(idx, fps, startF, endF), ...(withCues ? cueSpans(idx, fps, startF, endF) : [])];
}

/** ids the renderer must send a PNG for: items that show in at least one frame of the export (cues only when burned in). */
export function requiredRasterIds(p: ProjectV1, burnSubtitles: boolean): string[] {
  const fps = p.settings.fps;
  const spans = overlaySpansIn(buildTimelineIndex(p), fps, 0, usToFrame(timelineDurationUs(p), fps), burnSubtitles);
  return [...new Set(spans.map((s) => s.id))];
}
