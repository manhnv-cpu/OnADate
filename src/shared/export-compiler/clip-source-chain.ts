// The part of a clip's chain that decides WHICH source frames reach the grid and at what size: seek, `fps`, `trim`, `scale`,
// `pad`, pixel format. ONE source of truth: the export segment pass (video-clip-chain.ts) and the preview's still frame
// (still-frame-pass.ts) both call it, so the two sides shrink the same decoded frame with the same filters (T-011 option A2).
import { frameToUs, usToFfmpegTime } from '../time';
import type { Fps } from '../time';

export interface ClipSourceChainInput {
  /** Source time of the first frame (on the frame grid). */
  inUs: number;
  frames: number;
  fps: Fps;
  width: number;
  height: number;
  pix: 'yuv420p' | 'yuva420p';
  /** Length of the input window; export passes the exact difference of its two rounded edges. Default: `frames` frames. */
  durationUs?: number;
}

/** `preArgs` go in front of `-i`; `filters` are joined with `,` after the input label. */
export function clipSourceChain(p: ClipSourceChainInput): { preArgs: string[]; filters: string[] } {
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
      'setpts=expr=PTS-STARTPTS',
      `scale=w=${p.width}:h=${p.height}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
      `pad=w=${p.width}:h=${p.height}:x=(ow-iw)/2:y=(oh-ih)/2`,
      `format=pix_fmts=${p.pix}`,
      'setsar=sar=1',
    ],
  };
}
