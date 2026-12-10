// Text overlays and subtitle cues on the preview (phase 10b, ADR-005). WHICH items show at a time comes from `overlaySpansIn`, the
// function the export compiler uses too, so preview and export cannot disagree about a frame; WHERE a picture goes comes from
// `overlayOriginPx`; WHAT is drawn comes from `rasterizeText` (same function for the export PNG).
//  - overlayBitmapsAt: for the on-screen draw. Bitmaps live in a small LRU (raster-cache.ts) and are closed when evicted.
//  - captureOverlayBitmapsAt: for a capture. Bitmaps of its own that the CALLER closes, never shared with the cache (D2).
import type { SubtitleCue, TextOverlay, TextStyle } from '@shared/project/project-types';
import type { ProjectV1 } from '@shared/project/project-types';
import type { TimelineIndex } from '@shared/project/timeline-index';
import { overlayOriginPx, SUBTITLE_POSITION } from '@shared/text-overlay/overlay-geometry';
import { overlaySpansIn } from '@shared/text-overlay/overlay-spans';
import { usToFrame } from '@shared/time';
import { DEFAULT_SUBTITLE_STYLE } from '../../text-rasterizer/default-styles';
import { rasterCache } from '../../text-rasterizer/raster-cache';
import { rasterizeText } from '../../text-rasterizer/rasterize-text';
import { createCodeReporter } from '../report-code';

/**
 * A rasterised text/subtitle layer; x, y, width, height are pixels of the target frame.
 * Ownership: whoever made `bitmap` closes it. The preview pass hands out bitmaps owned by the cache (closed when it evicts them);
 * `captureOverlayBitmapsAt` hands out bitmaps owned by the caller. The compositor owns only the GPU texture it makes from a bitmap
 * (gl-textures.ts: capped LRU, freed on eviction/dispose) and skips a bitmap that is already closed (width 0).
 */
export interface OverlayBitmap {
  bitmap: ImageBitmap;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Frame {
  width: number;
  height: number;
}
interface Layer {
  text: string;
  style: TextStyle;
  position: TextOverlay['position'];
}

const report = createCodeReporter();

/** What shows at `tUs`, bottom to top: texts by track order, then the cue on screen (at the fixed subtitle position). */
function layersAt(p: ProjectV1, idx: TimelineIndex, tUs: number): Layer[] {
  const frame = usToFrame(tUs, p.settings.fps);
  const layers: Layer[] = [];
  for (const span of overlaySpansIn(idx, p.settings.fps, frame, frame + 1, true)) {
    if (span.kind === 'textOverlay') {
      const o: TextOverlay | undefined = idx.textById.get(span.id);
      if (o) layers.push({ text: o.text, style: o.style, position: o.position });
    } else {
      const c: SubtitleCue | undefined = idx.cueById.get(span.id);
      if (c) layers.push({ text: c.text, style: idx.trackById.get(c.trackId)?.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE, position: SUBTITLE_POSITION });
    }
  }
  return layers;
}

const styleKey = (s: TextStyle): string => [s.fontId, s.sizeRel, s.color, s.background ?? '-', s.align, s.bold ? 1 : 0, s.outlinePx].join('|');
const cacheKey = (l: Layer, f: Frame): string => `${f.width}x${f.height}\u0000${styleKey(l.style)}\u0000${l.text}`;

/** The bitmap of a layer, or null when it draws nothing. The caller owns the bitmap. */
async function bitmapOf(l: Layer, f: Frame): Promise<ImageBitmap | null> {
  const canvas = await rasterizeText({ text: l.text, style: l.style, frameWidth: f.width, frameHeight: f.height });
  return canvas === null ? null : createImageBitmap(canvas);
}

const place = (bitmap: ImageBitmap, position: TextOverlay['position'], f: Frame): OverlayBitmap => {
  const { width, height } = bitmap; // read now: a closed bitmap reports 0
  return { bitmap, ...overlayOriginPx(position, { width, height }, f), width, height };
};

/**
 * Overlays to draw on top of the picture at `tUs`, for a target frame of `frame` pixels. A text that cannot be drawn (a bundled font did
 * not load) is left out and reported once as `PREVIEW_OVERLAY_FAILED`, so the video still plays; the next frame tries again.
 */
export async function overlayBitmapsAt(p: ProjectV1, idx: TimelineIndex, tUs: number, frame: Frame): Promise<OverlayBitmap[]> {
  const out: OverlayBitmap[] = [];
  for (const layer of layersAt(p, idx, tUs)) {
    try {
      const bitmap = await rasterCache.get(cacheKey(layer, frame), async () => {
        const made = await bitmapOf(layer, frame);
        if (made === null) throw new Error('RASTER_EMPTY');
        return made;
      });
      out.push(place(bitmap, layer.position, frame));
    } catch {
      report('PREVIEW_OVERLAY_FAILED');
    }
  }
  return out;
}

/**
 * Overlays for a capture at the preset size: every bitmap is made for this call and the CALLER closes them all (frame-renderer
 * capture does in `finally`). Nothing is shared with the preview cache, so a later draw cannot close one in the middle of the capture.
 * A layer that cannot be drawn rejects (an export never loses a layer silently); bitmaps made so far are closed first.
 */
export async function captureOverlayBitmapsAt(p: ProjectV1, idx: TimelineIndex, tUs: number, frame: Frame): Promise<OverlayBitmap[]> {
  const out: OverlayBitmap[] = [];
  try {
    for (const layer of layersAt(p, idx, tUs)) {
      const bitmap = await bitmapOf(layer, frame);
      if (bitmap !== null) out.push(place(bitmap, layer.position, frame));
    }
    return out;
  } catch (err) {
    out.forEach((o) => o.bitmap.close());
    throw err;
  }
}
