// Time <-> pixel maths and viewport virtualisation. Pure functions. Zoom is kept as px per second (what users read),
// converted to px per microsecond (`k`) for the maths.
export const MIN_PX_PER_SECOND = 0.4; // 60 min fits in ~1 400 px
export const MAX_PX_PER_SECOND = 800;
export const DEFAULT_PX_PER_SECOND = 50;

export function clampPxPerSecond(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_PX_PER_SECOND;
  return Math.min(MAX_PX_PER_SECOND, Math.max(MIN_PX_PER_SECOND, v));
}

export const pxPerSecondToPxPerUs = (pxPerSecond: number): number => pxPerSecond / 1_000_000;

export const usToPx = (us: number, pxPerUs: number): number => us * pxPerUs;

/** Integer microseconds; `+ 0` turns -0 into 0. */
export const pxToUs = (px: number, pxPerUs: number): number => Math.round(px / pxPerUs) + 0;

export interface RangeUs {
  fromUs: number;
  toUs: number;
}

/** Time window shown by a scroll viewport, widened by `overscanPx` on both sides so scrolling does not show blanks. */
export function visibleRangeUs(scrollLeftPx: number, viewportPx: number, pxPerUs: number, overscanPx: number): RangeUs {
  return {
    fromUs: Math.max(0, pxToUs(scrollLeftPx - overscanPx, pxPerUs)),
    toUs: Math.max(0, pxToUs(scrollLeftPx + viewportPx + overscanPx, pxPerUs)),
  };
}

/** Items that overlap the window (touching its boundary does not count). Input order is kept. */
export function visibleItems<T extends { startUs: number; endUs: number }>(items: readonly T[], range: RangeUs): T[] {
  return items.filter((i) => i.endUs > range.fromUs && i.startUs < range.toUs);
}

/** Width of the scrolling canvas: the content plus half a viewport of room to drop things past the end. */
export function contentWidthPx(durationUs: number, pxPerUs: number, viewportPx: number): number {
  return Math.max(viewportPx, Math.ceil(usToPx(durationUs, pxPerUs)) + Math.ceil(viewportPx / 2));
}

const RULER_STEPS_US = [100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, 15_000_000, 30_000_000, 60_000_000, 120_000_000, 300_000_000, 600_000_000, 1_800_000_000, 3_600_000_000];
const MIN_LABEL_GAP_PX = 70;

/** Smallest "round" time step that keeps ruler labels at least 70 px apart. */
export function rulerStepUs(pxPerUs: number): number {
  return RULER_STEPS_US.find((s) => s * pxPerUs >= MIN_LABEL_GAP_PX) ?? RULER_STEPS_US[RULER_STEPS_US.length - 1] ?? 3_600_000_000;
}

/** "m:ss", "h:mm:ss", and "m:ss.d" when ticks are closer than a second. */
export function formatRulerLabel(us: number, stepUs: number): string {
  const totalSeconds = Math.floor(us / 1_000_000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  const clock = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  return stepUs < 1_000_000 ? `${clock}.${Math.floor((us % 1_000_000) / 100_000)}` : clock;
}

/** Visible window in lane pixels rounded outwards to multiples of `quantumPx`, so scrolling re-renders items only now and then. */
export function quantizeWindowPx(fromPx: number, toPx: number, quantumPx: number): { fromPx: number; toPx: number } {
  return { fromPx: Math.max(0, Math.floor(fromPx / quantumPx) * quantumPx), toPx: Math.ceil(toPx / quantumPx) * quantumPx };
}
