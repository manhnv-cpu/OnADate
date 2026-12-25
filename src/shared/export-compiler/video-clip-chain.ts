// The video of ONE segment window: per track the clips (and gaps) that fall inside the window, joined in time, then the tracks
// laid over each other. Every piece is a CFR stream at the project fps and the preset size, so the join never drops or repeats a
// frame (AC-012/013/014). Pure: returns a pass, main runs it.
import { EXPORT_PRESETS, QUALITY_MAP } from '../export-presets';
import type { Clip } from '../project/project-types';
import type { TimelineIndex } from '../project/timeline-index';
import { frameToUs, usToFfmpegTime, usToFrame } from '../time';
import type { Fps } from '../time';
import { activeCrossfadesByTo } from '../transition-geometry';
import type { ActiveCrossfade } from '../transition-geometry';
import { clipSourceChain } from './clip-source-chain';
import type { ExportCompileInput, ExportPass } from './export-compiler-types';
import { createGraphBuilder } from './graph-builder';
import type { GridClip } from './frame-grid';
import type { SegmentWindow } from './segment-plan';
import { colorAdjustFilters } from './stages/color-adjust-stage';
import { addTextOverlays } from './stages/overlay-stage';
import { clipFadeFilters, joinTrackSegments } from './stages/transition-stage';
import type { TrackSegment } from './stages/transition-stage';

/** A clip piece knows whether it holds the clip's first / last frame (fades) and how long it overlaps the piece before it (crossfade). */
type Piece =
  | { kind: 'clip'; clip: Clip; f0: number; f1: number; inUs: number; atStart: boolean; atEnd: boolean; crossfadeInUs: number }
  | { kind: 'gap'; f0: number; f1: number };

/** Pieces of one track inside [w.startF, w.endF), gaps included, or null when no clip of the track is in the window.
 *  A clip that fades in from the piece before it (a crossfade in force, D5) is NOT cut at `cursor`: its piece starts at its own first frame and
 *  overlaps that piece by the crossfade's frames, so no frame of the incoming clip is lost. */
function piecesOf(items: Clip[], grid: Map<string, GridClip>, fps: Fps, w: SegmentWindow, crossfades: Map<string, ActiveCrossfade>): Piece[] | null {
  const pieces: Piece[] = [];
  let cursor = w.startF;
  for (const clip of items) {
    const g = grid.get(clip.id);
    if (!g) continue;
    const startF = usToFrame(g.startUs, fps);
    const endF = usToFrame(g.startUs + g.durUs, fps);
    const xf = crossfades.get(clip.id);
    const prev = pieces[pieces.length - 1];
    const xfFrames = xf ? usToFrame(xf.durationUs, fps) : 0;
    const overlaps = xf !== undefined && prev?.kind === 'clip' && prev.clip.id === xf.fromClipId && startF >= w.startF && cursor - startF === xfFrames;
    const f0 = overlaps ? startF : Math.max(startF, cursor);
    const f1 = Math.min(endF, w.endF);
    if (f1 <= f0) continue;
    if (f0 > cursor) pieces.push({ kind: 'gap', f0: cursor, f1: f0 });
    // the overlap is a whole number of frames, so the xfade covers exactly the frames the two pieces share
    pieces.push({ kind: 'clip', clip, f0, f1, inUs: g.inUs + (frameToUs(f0, fps) - g.startUs), atStart: f0 === startF, atEnd: f1 === endF, crossfadeInUs: overlaps ? frameToUs(xfFrames, fps) : 0 });
    cursor = f1;
  }
  if (pieces.length === 0) return null;
  if (cursor < w.endF) pieces.push({ kind: 'gap', f0: cursor, f1: w.endF });
  return pieces;
}

export function buildSegmentPass(i: ExportCompileInput, idx: TimelineIndex, grid: Map<string, GridClip>, w: SegmentWindow, outputPath: string): ExportPass {
  const fps = i.project.settings.fps;
  const { width, height } = EXPORT_PRESETS[i.presetId];
  const g = createGraphBuilder();
  const crossfades = activeCrossfadesByTo(i.project);
  const layers = idx.videoLanes.map((l) => piecesOf(l.lane.items, grid, fps, w, crossfades)).filter((p): p is Piece[] => p !== null);
  if (layers.length === 0) layers.push([{ kind: 'gap', f0: w.startF, f1: w.endF }]); // nothing but black in this window

  let current = '';
  layers.forEach((pieces, layer) => {
    const pix = layer === 0 ? 'yuv420p' : 'yuva420p'; // upper layers keep an alpha channel so their gaps show the layer below
    const segs: TrackSegment[] = pieces.map((p) => {
      const durationUs = frameToUs(p.f1, fps) - frameToUs(p.f0, fps);
      if (p.kind === 'gap') {
        const src = `color=c=${layer === 0 ? 'black' : 'black@0'}:s=${width}x${height}:r=${fps}:d=${usToFfmpegTime(durationUs)}`;
        // `durationUs` is a difference of two rounded values and can be 1 us over the frames' worth: `color` then emits one frame more
        // (H-1, review T-046). The frame count is exact, so the source is cut to it.
        return { label: g.chain([], [src, `format=pix_fmts=${pix}`, 'setsar=sar=1', `trim=end_frame=${p.f1 - p.f0}`]), durationUs, clipId: null };
      }
      const path = i.assetPaths[p.clip.assetId] ?? '';
      const source = idx.assetById.get(p.clip.assetId)?.kind === 'image' ? 'image' : 'video'; // a picture loops, the source time is ignored (T-111)
      const chain = clipSourceChain({ source, inUs: p.inUs, frames: p.f1 - p.f0, fps, width, height, pix, durationUs });
      const n = g.input({ path, preArgs: chain.preArgs, kind: source === 'image' ? 'image' : 'media' });
      const filters = [
        ...chain.filters,
        ...colorAdjustFilters(p.clip.effects),
        ...clipFadeFilters(p.clip, i.project.transitions, fps, { frames: p.f1 - p.f0, atClipStart: p.atStart, atClipEnd: p.atEnd }),
      ];
      return { label: g.chain([`${n}:v`], filters), durationUs, clipId: p.clip.id, crossfadeInUs: p.crossfadeInUs };
    });
    const joined = joinTrackSegments(g, segs, i.project.transitions);
    current = layer === 0 ? joined : g.chain([current, joined], ['overlay=x=0:y=0:format=auto']);
  });
  current = addTextOverlays(g, current, i, w);
  const out = g.chain([current], ['format=pix_fmts=yuv420p']);

  const frames = w.endF - w.startF;
  const durationUs = w.endUs - w.startUs;
  return {
    inputs: g.inputs(),
    filterGraph: g.toGraph(),
    outputArgs: ['-map', `[${out}]`, '-an', '-r', String(fps), '-fps_mode', 'cfr', ...QUALITY_MAP[i.presetId][i.quality], '-frames:v', String(frames), '-n', outputPath],
    outputPath,
    durationUs,
    weight: Math.max(1, Math.round(durationUs / 1_000_000)),
    expectFrames: frames,
  };
}
