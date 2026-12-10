// P12b (FR-024, FR-025): fades and crossfades of one segment window. The stage receives pieces already cut to the window.
//  - `fade` (D4): N frames, `nb_frames=N-1`, so the first (fade-in) or last (fade-out) frame is black and the N-th is full picture; only the
//    piece that holds the clip's first / last frame fades, and only when the whole fade fits in it (planSegments never cuts inside one).
//  - `xfade` (ADR-004): a piece that carries `crossfadeInUs` overlaps the end of the piece before it; the pair becomes one block.
//    Blocks (and gaps) are then joined by a plain concat, a hard cut.
import type { Clip, Transition } from '../../project/project-types';
import { fadeDurationUs, fadeFrames } from '../../transition-geometry';
import { usToFfmpegTime } from '../../time';
import type { Fps } from '../../time';
import type { GraphBuilder } from '../export-compiler-types';

export interface TrackSegment {
  label: string;
  durationUs: number;
  clipId: string | null; // null = a gap
  /** The first part of this piece overlaps the end of the piece before it by this long (a crossfade in force). */
  crossfadeInUs?: number;
}

/** What a piece is of its clip: how many frames it has and whether it holds the clip's first / last frame. */
export interface PieceSpan {
  frames: number;
  atClipStart: boolean;
  atClipEnd: boolean;
}

export function clipFadeFilters(clip: Clip, transitions: Transition[], fps: Fps, span: PieceSpan): string[] {
  const filters: string[] = [];
  const fadeIn = fadeFrames(fadeDurationUs(transitions, clip.id, 'fadeFromBlack'), fps);
  const fadeOut = fadeFrames(fadeDurationUs(transitions, clip.id, 'fadeToBlack'), fps);
  if (span.atClipStart && fadeIn > 0 && fadeIn <= span.frames) filters.push(`fade=t=in:start_frame=0:nb_frames=${fadeIn - 1}:color=black`);
  if (span.atClipEnd && fadeOut > 0 && fadeOut <= span.frames) filters.push(`fade=t=out:start_frame=${span.frames - fadeOut}:nb_frames=${fadeOut - 1}:color=black`);
  return filters;
}

export function joinTrackSegments(g: GraphBuilder, segs: TrackSegment[], _transitions: Transition[]): string {
  const blocks: { label: string; durationUs: number }[] = [];
  for (const s of segs) {
    const last = blocks[blocks.length - 1];
    const d = s.crossfadeInUs ?? 0;
    if (last && s.clipId !== null && d > 0) {
      const xfade = `xfade=transition=fade:duration=${usToFfmpegTime(d)}:offset=${usToFfmpegTime(last.durationUs - d)}`;
      blocks[blocks.length - 1] = { label: g.chain([last.label, s.label], [xfade]), durationUs: last.durationUs + s.durationUs - d };
    } else blocks.push({ label: s.label, durationUs: s.durationUs });
  }
  const only = blocks[0];
  if (blocks.length === 1 && only) return only.label;
  return g.chain(blocks.map((b) => b.label), [`concat=n=${blocks.length}:v=1:a=0`]);
}
