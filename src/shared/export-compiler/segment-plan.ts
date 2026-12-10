// Where the video of an export is cut into segments (OQ-010, owner Q1 2026-11-24). Pure.
// Target 25 s inside [20, 30] s; every cut is a frame index, so each segment is a whole number of frames. A cut never falls
// strictly inside a text overlay, a subtitle cue, a transition zone or a clip fade (the edge itself is allowed).
import { clipEndUs, timelineDurationUs } from '../project/timeline-index';
import type { ProjectV1 } from '../project/project-types';
import { frameToUs, usToFrame } from '../time';
import type { Fps } from '../time';

export interface SegmentRule {
  targetUs: number;
  minUs: number;
  maxUs: number;
}
export const DEFAULT_SEGMENT_RULE: SegmentRule = { targetUs: 25_000_000, minUs: 20_000_000, maxUs: 30_000_000 };

export interface SegmentWindow {
  index: number;
  startF: number;
  endF: number;
  startUs: number;
  endUs: number;
}

type Zone = [number, number]; // frames, open interval: a cut f is forbidden when a < f < b

/** Zones where a cut would split something that has to stay in one piece. ColorAdjustEffect has no time range: no zone. */
function forbiddenZones(p: ProjectV1, fps: Fps): Zone[] {
  const f = (us: number): number => usToFrame(us, fps);
  const zones: Zone[] = [];
  for (const o of p.textOverlays) zones.push([f(o.timelineStartUs), f(o.timelineStartUs + o.durationUs)]);
  for (const c of p.subtitleCues) zones.push([f(c.startUs), f(c.endUs)]);
  const byId = new Map(p.clips.map((c) => [c.id, c]));
  for (const t of p.transitions) {
    // The seam is the end of the outgoing clip / the start of the incoming one. The zone reaches N = f(d) frames either side of the seam FRAME, the
    // same N the export draws a fade or a crossfade with (fadeFrames, xfade), so it covers every frame of a fade (P12b). Rounding f(m - d) and
    // f(m + d) on their own can fall one frame short of N when d is a half frame, and a cut one frame inside a fade makes the export drop it.
    const from = byId.get(t.fromClipId ?? '');
    const to = byId.get(t.toClipId ?? '');
    const marks = [from ? clipEndUs(from) : null, to ? to.timelineStartUs : null];
    const reach = f(t.durationUs);
    for (const m of marks) if (m !== null) zones.push([f(m) - reach, f(m) + reach]);
  }
  for (const c of p.clips) {
    if (c.fadeInUs > 0) zones.push([f(c.timelineStartUs), f(c.timelineStartUs + c.fadeInUs)]);
    if (c.fadeOutUs > 0) zones.push([f(clipEndUs(c) - c.fadeOutUs), f(clipEndUs(c))]);
  }
  return zones;
}

/** Sorted; zones that really overlap are joined (touching ones stay apart: a cut on their shared edge is legal). */
function mergeZones(zones: Zone[]): Zone[] {
  const sorted = zones.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const merged: Zone[] = [];
  for (const z of sorted) {
    const last = merged[merged.length - 1];
    if (last && z[0] < last[1]) last[1] = Math.max(last[1], z[1]);
    else merged.push([z[0], z[1]]);
  }
  return merged;
}

/** The zone that has `frame` strictly inside it, or null. Binary search: a project may carry thousands of cues. */
function zoneAround(zones: Zone[], frame: number): Zone | null {
  let lo = 0;
  let hi = zones.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((zones[mid]?.[0] ?? Infinity) < frame) lo = mid + 1;
    else hi = mid;
  }
  const z = zones[lo - 1];
  return z && frame < z[1] ? z : null;
}

export function planSegments(p: ProjectV1, fps: Fps, rule: SegmentRule = DEFAULT_SEGMENT_RULE): SegmentWindow[] {
  const totalF = usToFrame(timelineDurationUs(p), fps);
  if (totalF <= 0) return [];
  const zones = mergeZones(forbiddenZones(p, fps));
  const minF = Math.max(1, usToFrame(rule.minUs, fps));
  const maxF = Math.max(minF, usToFrame(rule.maxUs, fps));
  const targetF = Math.min(maxF, Math.max(minF, usToFrame(rule.targetUs, fps)));
  const windows: SegmentWindow[] = [];
  const push = (startF: number, endF: number): void => {
    windows.push({ index: windows.length, startF, endF, startUs: frameToUs(startF, fps), endUs: frameToUs(endF, fps) });
  };

  let start = 0;
  while (totalF - start > maxF) {
    let cut = -1;
    for (let d = 0; d <= Math.max(targetF - minF, maxF - targetF) && cut < 0; d++) {
      for (const cand of d === 0 ? [start + targetF] : [start + targetF - d, start + targetF + d]) {
        if (cand >= start + minF && cand <= start + maxF && zoneAround(zones, cand) === null) {
          cut = cand;
          break;
        }
      }
    }
    if (cut < 0) {
      // No frame in [min, max] is free: take the first free frame after max (the zone end); none before the end => one last segment.
      let f = start + maxF + 1;
      for (let z = zoneAround(zones, f); z !== null; z = zoneAround(zones, f)) f = z[1];
      if (f >= totalF) break;
      cut = f;
    }
    push(start, cut);
    start = cut;
  }
  push(start, totalF);
  return windows;
}
