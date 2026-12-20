// Text overlays and burned-in subtitles of ONE segment window (ADR-005 a3). Every stretch of frames in which an item shows becomes
// one looped PNG input: [transparent gap before][the picture][transparent gap after] joined by `concat` so that the stream is exactly as
// long as the window, then `overlay` at the shared origin. The gap lengths are window-local frame counts, so the same project cut at
// different places draws the same frames. Which frames an item shows in is decided by overlaySpansIn (shared with the preview).
// Filters used: color, format, setsar, trim, setpts, concat, overlay: all already in FILTER_OPTION_SCHEMA with number/size/enum values.
import { EXPORT_PRESETS } from '../../export-presets';
import type { ProjectV1 } from '../../project/project-types';
import { buildTimelineIndex } from '../../project/timeline-index';
import type { TimelineIndex } from '../../project/timeline-index';
import { overlayOriginPx, SUBTITLE_POSITION } from '../../text-overlay/overlay-geometry';
import { overlaySpansIn } from '../../text-overlay/overlay-spans';
import type { OverlaySpan } from '../../text-overlay/overlay-spans';
import { frameToUs, usToFfmpegTime } from '../../time';
import type { Fps } from '../../time';
import type { ExportCompileInput, GraphBuilder, RasterRef } from '../export-compiler-types';
import type { SegmentWindow } from '../segment-plan';

// One window = one call, a long project has dozens of windows: build the index once per project object (requests are not mutated).
const indexes = new WeakMap<ProjectV1, TimelineIndex>();
function indexOf(p: ProjectV1): TimelineIndex {
  let idx = indexes.get(p);
  if (!idx) {
    idx = buildTimelineIndex(p);
    indexes.set(p, idx);
  }
  return idx;
}

const durationOf = (f0: number, f1: number, fps: Fps): number => frameToUs(f1, fps) - frameToUs(f0, fps);

/** `frames` transparent frames of the picture's size. The count is exact, so the source is cut to it (see video-clip-chain.ts gaps). */
function gap(g: GraphBuilder, r: RasterRef, frames: number, fps: Fps, f0: number, f1: number): string {
  return g.chain([], [`color=c=black@0:s=${r.width}x${r.height}:r=${fps}:d=${usToFfmpegTime(durationOf(f0, f1, fps))}`, 'format=pix_fmts=yuva420p', 'setsar=sar=1', `trim=end_frame=${frames}`]);
}

/** The stream that covers the whole window [w.startF, w.endF) and is transparent except in [span.f0, span.f1). */
function timedPicture(g: GraphBuilder, r: RasterRef, span: OverlaySpan, w: SegmentWindow, fps: Fps): string {
  const frames = span.f1 - span.f0;
  // `-pattern_type none`: the raster name is app-made, but every image2 input carries it (spawn policy, audit T-111 S-03)
  const n = g.input({ path: r.path, preArgs: ['-pattern_type', 'none', '-loop', '1', '-framerate', String(fps), '-t', usToFfmpegTime(durationOf(span.f0, span.f1, fps))], kind: 'image' });
  const picture = g.chain([`${n}:v`], [`trim=end_frame=${frames}`, 'setpts=expr=PTS-STARTPTS', 'format=pix_fmts=yuva420p', 'setsar=sar=1']);
  const parts = [
    ...(span.f0 > w.startF ? [gap(g, r, span.f0 - w.startF, fps, w.startF, span.f0)] : []),
    picture,
    ...(span.f1 < w.endF ? [gap(g, r, w.endF - span.f1, fps, span.f1, w.endF)] : []),
  ];
  return parts.length === 1 ? picture : g.chain(parts, [`concat=n=${parts.length}:v=1:a=0`]);
}

export function addTextOverlays(g: GraphBuilder, baseLabel: string, i: ExportCompileInput, w: SegmentWindow): string {
  const fps = i.project.settings.fps;
  const idx = indexOf(i.project);
  const frame = EXPORT_PRESETS[i.presetId];
  const rasters = new Map(i.rasters.map((r) => [r.refId, r]));
  let current = baseLabel;
  for (const span of overlaySpansIn(idx, fps, w.startF, w.endF, i.burnSubtitles)) {
    const r = rasters.get(span.id);
    if (!r) throw new Error('raster-missing'); // main's checkRasters refuses this request first; never draw nothing silently
    const position = span.kind === 'subtitleCue' ? SUBTITLE_POSITION : idx.textById.get(span.id)?.position;
    if (!position) throw new Error('raster-missing');
    const { x, y } = overlayOriginPx(position, r, frame);
    current = g.chain([current, timedPicture(g, r, span, w, fps)], [`overlay=x=${x}:y=${y}:format=auto`]);
  }
  return current;
}
