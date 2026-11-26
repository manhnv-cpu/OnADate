// P12 replaces these bodies (fades, crossfades). `joinTrackSegments` is the join of one track's pieces inside a segment window:
// plain concat, which is a hard cut. The stage receives clips already cut to the window and only the transitions inside it.
import type { Clip, Transition } from '../../project/project-types';
import type { GraphBuilder } from '../export-compiler-types';

export interface TrackSegment {
  label: string;
  durationUs: number;
  clipId: string | null; // null = a gap
}

export function clipFadeFilters(_clip: Clip, _transitions: Transition[], _fps: number): string[] {
  return [];
}

export function joinTrackSegments(g: GraphBuilder, segs: TrackSegment[], _transitions: Transition[]): string {
  const only = segs[0];
  if (segs.length === 1 && only) return only.label;
  return g.chain(segs.map((s) => s.label), [`concat=n=${segs.length}:v=1:a=0`]);
}
