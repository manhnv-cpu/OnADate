// Time is an integer number of microseconds everywhere (ADR-003, BR-008).
// Frame boundaries are round(n * 1e6 / fps): 30 fps does not divide 1e6, so always go through these helpers.
// Non-finite input throws RangeError (never "NaN.000NaN"); -0 is normalised to 0 so equality checks stay sane.

export type Fps = 30 | 60;

const US_PER_SECOND = 1_000_000;

function finite(n: number, what: string): number {
  if (!Number.isFinite(n)) throw new RangeError(`${what} must be a finite number, got ${n}`);
  return n;
}

/** Math.round that never returns -0 (`-0 + 0` is `+0`). */
const round = (n: number): number => Math.round(n) + 0;

export function frameToUs(n: number, fps: Fps): number {
  return round((finite(n, 'frame') * US_PER_SECOND) / fps);
}

export function usToFrame(us: number, fps: Fps): number {
  return round((finite(us, 'us') * fps) / US_PER_SECOND);
}

export function snapToFrameUs(us: number, fps: Fps): number {
  return frameToUs(usToFrame(us, fps), fps);
}

/** FFmpeg `-ss`/`-t` value with 6 decimals. Integer arithmetic avoids floating point drift on long timelines. */
export function usToFfmpegTime(us: number): string {
  const rounded = round(finite(us, 'us'));
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const seconds = Math.floor(abs / US_PER_SECOND);
  const micros = abs - seconds * US_PER_SECOND;
  return `${sign}${seconds}.${String(micros).padStart(6, '0')}`;
}

export function msToUs(ms: number): number {
  return round(finite(ms, 'ms') * 1000);
}
