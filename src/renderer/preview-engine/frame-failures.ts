// Failure bookkeeping of the frame loop: how many frames or settles threw, and when a streak of failures is too long to be
// transient. Reports error CODES only (never messages or data).
/** A frame that fails this many times in a row (about 2 s at 60 Hz) is not transient: playback stops instead of spinning. */
export const MAX_CONSECUTIVE_FRAME_FAILURES = 120;

export function createFrameFailures(report: (code: string) => void) {
  let total = 0;
  let streak = 0;
  return {
    /** A seek/settle threw (never rejects out of the controller). */
    settleFailed(): void {
      total += 1;
      report('PREVIEW_SETTLE_FAILED');
    },
    /** One playback frame threw or its draw rejected. True when the streak is long enough that playback should stop. */
    frameFailed(code: 'PREVIEW_FRAME_FAILED' | 'PREVIEW_GL_LOST' = 'PREVIEW_FRAME_FAILED'): boolean {
      total += 1;
      streak += 1;
      report(code);
      if (streak < MAX_CONSECUTIVE_FRAME_FAILURES) return false;
      report('PREVIEW_RENDER_FAILED');
      return true;
    },
    frameDrawn(): void {
      streak = 0;
    },
    total: () => total,
  };
}
