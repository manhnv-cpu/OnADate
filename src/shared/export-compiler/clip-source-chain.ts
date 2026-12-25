// The part of a clip's chain that decides WHICH source frames reach the grid and at what size: seek, `fps`, `trim`, `scale`,
// `pad`, pixel format. ONE source of truth: the export segment pass (video-clip-chain.ts) and the preview's still frame
// (still-frame-pass.ts) both call it, so the two sides shrink the same decoded frame with the same filters (T-011 option A2).
// An image source (T-111) is one picture looped for the window: no seek, `-pattern_type none` (image2 would otherwise read a name
// holding `%d` as a pattern of OTHER files). EXIF orientation is applied by ffmpeg's autorotate (spike 2026-12-17, branch A).
import { frameToUs, usToFfmpegTime } from '../time';
import type { Fps } from '../time';

export type ClipSource = 'video' | 'image';

export interface ClipSourceChainInput {
  /** 'image': the asset is a still picture (src/shared/project/asset-kinds.ts). Default 'video'. */
  source?: ClipSource;
  /** Source time of the first frame (on the frame grid). Ignored for an image. */
  inUs: number;
  frames: number;
  fps: Fps;
  width: number;
  height: number;
  pix: 'yuv420p' | 'yuva420p';
  /** Length of the input window; export passes the exact difference of its two rounded edges. Default: `frames` frames. */
  durationUs?: number;
}

/** Size, pad and pixel format: identical for every source, so an image is letterboxed like a video (FR-005 AC 4). */
const fitFilters = (p: ClipSourceChainInput): string[] => [
  'setpts=expr=PTS-STARTPTS',
  `scale=w=${p.width}:h=${p.height}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
  `pad=w=${p.width}:h=${p.height}:x=(ow-iw)/2:y=(oh-ih)/2`,
  `format=pix_fmts=${p.pix}`,
  'setsar=sar=1',
];

/** `preArgs` go in front of `-i`; `filters` are joined with `,` after the input label. */
export function clipSourceChain(p: ClipSourceChainInput): { preArgs: string[]; filters: string[] } {
  if (p.source === 'image') {
    // `-framerate` = project fps: one decoded picture per output frame was measured at 0.44x real time for 4000x3000 (spike d);
    // `-framerate 1` + fps duplication produced too few frames. `trim` keeps exactly `frames`.
    const durationUs = p.durationUs ?? frameToUs(p.frames, p.fps);
    return {
      preArgs: ['-pattern_type', 'none', '-loop', '1', '-framerate', String(p.fps), '-t', usToFfmpegTime(durationUs)],
      filters: [`fps=fps=${p.fps}:eof_action=pass`, `trim=end_frame=${p.frames}`, ...fitFilters(p)],
    };
  }
  // Seek half a frame BEFORE the cut: `-ss` drops frames stamped earlier than it, and a variable-frame-rate source stamps its frames a few ms
  // either side of the grid, so the frame that belongs ON the cut could be dropped (a flash lost at a seam). Half a frame early keeps the
  // frame nearest the cut and still drops the one before it. `fps` is then told where the cut is (`start_time` = that half frame) instead of
  // taking the first frame's jittered stamp as time 0, so every later frame rounds onto the same grid slot as in a one-piece render
  // (AC-037: rebasing on the first frame moved frames by one slot in the middle of segments).
  const halfFrameUs = Math.floor(frameToUs(1, p.fps) / 2);
  const seekUs = Math.max(0, p.inUs - halfFrameUs);
  const durationUs = p.durationUs ?? frameToUs(p.frames, p.fps);
  return {
    preArgs: ['-ss', usToFfmpegTime(seekUs), '-t', usToFfmpegTime(durationUs)],
    filters: [
      `fps=fps=${p.fps}:start_time=${usToFfmpegTime(p.inUs - seekUs)}:eof_action=pass`,
      `trim=end_frame=${p.frames}`, // exactly this many frames: with `start_time`, fps pads one extra frame at the end of the input
      ...fitFilters(p),
    ],
  };
}
