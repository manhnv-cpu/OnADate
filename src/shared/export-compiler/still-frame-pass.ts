// The preview's still frame (phase 09a, T-011 option A2): ONE frame of the ORIGINAL media, decoded by main's ffmpeg through the
// export's own seek / fps / trim / scale / pad (clip-source-chain.ts) at the size it will be shown. Playback stays on the 720p
// proxy; a paused or captured frame comes from here, so the capture and the export shrink the same decoded frame the same way.
// Pure: returns a pass description, main runs it (src/main/media/still-frame-service.ts).
import type { Clip } from '../project/project-types';
import { frameToUs, usToFrame } from '../time';
import type { Fps } from '../time';
import { clipSourceChain } from './clip-source-chain';
import type { ClipSource } from './clip-source-chain';
import type { ExportInput } from './export-compiler-types';
import { clipOnFrameGrid } from './frame-grid';
import { createGraphBuilder } from './graph-builder';

/** One 1080p frame's worth of pixels: every project size (1920x1080, 1080x1920, 1440x1080, 1080x1080, 1080x1350) is at most this many pixels, so a still never needs more. */
export const STILL_MAX_PIXELS = 1920 * 1080;

/**
 * Source time the export would start `timelineFrame` from (the `inUs` of its piece), or null when the clip does not show that
 * frame (outside it, or shorter than half a frame).
 */
export function stillSourceUs(clip: Clip, timelineFrame: number, fps: Fps): number | null {
  const grid = clipOnFrameGrid(clip, fps);
  if (!grid.ok) return null;
  const startF = usToFrame(grid.data.startUs, fps);
  const endF = usToFrame(grid.data.startUs + grid.data.durUs, fps);
  if (!Number.isInteger(timelineFrame) || timelineFrame < startF || timelineFrame >= endF) return null;
  return grid.data.inUs + (frameToUs(timelineFrame, fps) - grid.data.startUs);
}

export interface StillFrameInput {
  path: string;
  sourceUs: number;
  fps: Fps;
  width: number;
  height: number;
  /** 'image' for a still picture asset (T-111): the same looped image2 input as the export. Default 'video'. */
  source?: ClipSource;
}

export function buildStillFramePass(i: StillFrameInput): { inputs: ExportInput[]; filterGraph: string; outputArgs: string[] } {
  const g = createGraphBuilder();
  const chain = clipSourceChain({ source: i.source, inUs: i.sourceUs, frames: 1, fps: i.fps, width: i.width, height: i.height, pix: 'yuv420p' });
  const n = g.input({ path: i.path, preArgs: chain.preArgs, kind: i.source === 'image' ? 'image' : 'media' });
  const out = g.chain([`${n}:v`], chain.filters);
  // yuv420p in the graph (as the export's bottom layer), RGBA only on the way out: the schema allows no `format=rgba`, and swscale does the conversion.
  return { inputs: g.inputs(), filterGraph: g.toGraph(), outputArgs: ['-map', `[${out}]`, '-an', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'] };
}
