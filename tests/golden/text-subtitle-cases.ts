// Project builders for the text / subtitle golden cases (AC-017, AC-021); the picture checks are in text-subtitle-pixels.ts. Fixture A =
// coded-1080p30-h264-10s.mp4 (1080p, 30 fps, 10 s): a soft gradient under a frame-code strip at the top. Text sits at y >= 0.2. Plain Node: no Playwright.
import type { MediaAsset, ProjectV1, TextStyle } from '../../src/shared/project/project-types';
import { DEFAULT_SUBTITLE_STYLE } from '../../src/renderer/text-rasterizer/default-styles';
import { frameToUs, usToFrame } from '../../src/shared/time';
import { makeClip, makeCue, makeTextOverlay, makeTrack } from '../support/project-builder';

export const FIXTURE_A = 'coded-1080p30-h264-10s.mp4';
export const S = 1_000_000;
export const VIETNAMESE_TEXT = 'Ặ Ơ Ư đường phố Hà Nội';

/** White text, black outline (outlinePx > 0): maximum contrast, so SSIM inside the range is far below 0.99 when the text is missing. */
export const GOLDEN_TEXT_STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.08, color: '#FFFFFFFF', background: null, align: 'center', bold: true, outlinePx: 3 };
export const GOLDEN_SUBTITLE_STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.07, color: '#FFFFFFFF', background: '#000000B2', align: 'center', bold: true, outlinePx: 3 };

const asset = (assets: Map<string, MediaAsset>): MediaAsset => {
  const a = assets.get(FIXTURE_A);
  if (!a) throw new Error('fixture A not imported');
  return a;
};

/** `count` frame starts spread evenly over the frames [startF + 1, endF - 2] of a range [startF, endF): never its first or last frame. */
export function framesInRange(startF: number, endF: number, count: number): number[] {
  const first = startF + 1;
  const last = endF - 2;
  return Array.from({ length: count }, (_, i) => first + Math.round((i * (last - first)) / (count - 1)));
}
export const framesToUs = (frames: number[]): number[] => frames.map((k) => frameToUs(k, 30));

/** A[0-10 s] at 0; text 2-8 s (frames 60-239). `overlay: false` is the same project without the text. `vertical`: 9:16 project (1080x1920). */
export function singleClipProject(assets: Map<string, MediaAsset>, o: { overlay: boolean; vertical?: boolean }): Partial<ProjectV1> {
  const a = asset(assets);
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const t1 = makeTrack('text', { order: 1, name: 'T1' });
  const texts = o.overlay ? [makeTextOverlay({ trackId: t1.id, text: VIETNAMESE_TEXT, timelineStartUs: 2 * S, durationUs: 6 * S, style: GOLDEN_TEXT_STYLE })] : [];
  const settings = o.vertical === true ? ({ aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 } as const) : undefined;
  return {
    ...(settings ? { settings } : {}),
    assets: [a],
    tracks: [v1, t1],
    clips: [makeClip({ trackId: v1.id, assetId: a.id, sourceInUs: 0, sourceOutUs: 10 * S })],
    textOverlays: texts,
  };
}

/** A[0-4 s] at 0 + A[6-10 s] at 4 s (the clip cut is frame 120); text 3-6 s (frames 90-179, the cut inside it). */
export function cutProject(assets: Map<string, MediaAsset>): Partial<ProjectV1> {
  const a = asset(assets);
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const t1 = makeTrack('text', { order: 1, name: 'T1' });
  return {
    assets: [a],
    tracks: [v1, t1],
    clips: [
      makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4 * S }),
      makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: 4 * S, sourceInUs: 6 * S, sourceOutUs: 10 * S }),
    ],
    textOverlays: [makeTextOverlay({ trackId: t1.id, text: VIETNAMESE_TEXT, timelineStartUs: 3 * S, durationUs: 3 * S, style: GOLDEN_TEXT_STYLE })],
  };
}

/** Cues of the burn-in project: 23-25 s and 25-27 s touch at frame 750 (the planned segment cut); 30.017-31.234 s is off the 30 fps grid. */
export const BURN_IN_CUES: { startUs: number; endUs: number; text: string }[] = [
  { startUs: 23 * S, endUs: 25 * S, text: 'Phụ đề trước mối cắt' },
  { startUs: 25 * S, endUs: 27 * S, text: 'Phụ đề sau mối cắt' },
  { startUs: 30_017_000, endUs: 31_234_000, text: 'Phụ đề lệch lưới khung' },
];
/** Frames each side of the cue edges and of the segment cut (750). */
export const BURN_IN_FRAMES = [689, 690, 749, 750, 809, 810, 900, 901, 936, 937];

/**
 * Which cue ADR-005 D3 (usToFrame(start) <= k < usToFrame(end), overlap-free here: the cues touch at 750) puts on screen at each sampled frame: an index into
 * BURN_IN_CUES, or null for none. Literals, so a shared error in the cue rule (e.g. cue 1 at 749 replaced by cue 2) is seen: both sides would show it alike.
 */
export const CUE_AT_FRAME: Record<number, number | null> = { 689: null, 690: 0, 749: 0, 750: 1, 809: 1, 810: null, 900: null, 901: 2, 936: 2, 937: null };
/** Measured ink-box width of each cue (fraction of the frame width), same order as BURN_IN_CUES; see CUE_WIDTH_TOL in text-subtitle-pixels.ts. */
export const CUE_INK_WIDTH = [0.4097, 0.3708, 0.437];
export const cueWidthAt = (frame: number): number | undefined => {
  const cue = CUE_AT_FRAME[frame];
  return cue === null || cue === undefined ? undefined : CUE_INK_WIDTH[cue];
};

/** Is a cue on screen at the frame that starts at `tUs`? The rule of ADR-005 D3 (overlay-spans.ts): usToFrame(start) <= k < usToFrame(end), on the 30 fps grid. */
export const cueActiveAt = (tUs: number): boolean => {
  const k = usToFrame(tUs, 30);
  return BURN_IN_CUES.some((c) => usToFrame(c.startUs, 30) <= k && k < usToFrame(c.endUs, 30));
};

/** 5 x A (10 s each) end to end = 50 s. `cues: false` is the same project without a subtitle cue (the subtitle track stays). */
export function burnInProject(assets: Map<string, MediaAsset>, o: { cues: boolean }): Partial<ProjectV1> {
  const a = asset(assets);
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const s1 = makeTrack('subtitle', { order: 1, name: 'S1', subtitleStyle: GOLDEN_SUBTITLE_STYLE });
  return {
    assets: [a],
    tracks: [v1, s1],
    clips: [0, 1, 2, 3, 4].map((i) => makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: i * 10 * S, sourceInUs: 0, sourceOutUs: 10 * S })),
    subtitleCues: o.cues ? BURN_IN_CUES.map((c) => makeCue({ trackId: s1.id, ...c })) : [],
  };
}

/** A[0-10 s] at 0; ONE cue 2-8 s (frames 60-239) in the product's default subtitle style (Regular, no outline, box #00000099). `cue: false`: same project, no cue. */
export const DEFAULT_STYLE_CUE_TEXT = 'Phụ đề theo kiểu mặc định của sản phẩm';
export function defaultStyleSubtitleProject(assets: Map<string, MediaAsset>, o: { cue: boolean }): Partial<ProjectV1> {
  const a = asset(assets);
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const s1 = makeTrack('subtitle', { order: 1, name: 'S1', subtitleStyle: DEFAULT_SUBTITLE_STYLE });
  const cues = o.cue ? [makeCue({ trackId: s1.id, startUs: 2 * S, endUs: 8 * S, text: DEFAULT_STYLE_CUE_TEXT })] : [];
  return { assets: [a], tracks: [v1, s1], clips: [makeClip({ trackId: v1.id, assetId: a.id, sourceInUs: 0, sourceOutUs: 10 * S })], subtitleCues: cues };
}
