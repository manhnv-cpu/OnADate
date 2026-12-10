// Shared setup of the overlay-pass tests (split for the 200-line cap, code review L8): fake bitmaps that report width 0 once closed,
// a project with texts, and the widths the preview pass hands out. Each test file mocks `rasterize-text` itself (vi.mock is per file).
import { afterEach, beforeEach, vi } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { overlayBitmapsAt } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { rasterCache } from '../../../../src/renderer/text-rasterizer/raster-cache';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

export const FRAME = { width: 1920, height: 1080 };
export const S = 1_000_000;
export interface FakeBitmap { width: number; height: number; close: ReturnType<typeof vi.fn<() => void>> }

/** Registers the per-test reset; `fakes.made` lists the bitmaps created in the current test. */
export function useFakeBitmaps(): { made: FakeBitmap[] } {
  const fakes: { made: FakeBitmap[] } = { made: [] };
  beforeEach(() => {
    rasterCache.clear();
    vi.mocked(rasterizeText).mockClear();
    fakes.made = [];
    vi.stubGlobal('createImageBitmap', vi.fn(async (c: { width: number; height: number }) => {
      const b: FakeBitmap = { width: c.width, height: c.height, close: vi.fn<() => void>(() => void (b.width = 0)) };
      fakes.made.push(b);
      return b;
    }));
  });
  afterEach(() => vi.unstubAllGlobals());
  return fakes;
}

export const withText = (texts: [string, number, number][], over: Partial<ProjectV1> = {}) => {
  const track = makeTrack('text', { order: 0 });
  const project = makeProject({ tracks: [track], textOverlays: texts.map(([text, start, end]) => makeTextOverlay({ trackId: track.id, text, timelineStartUs: start, durationUs: end - start })), ...over });
  return { project, idx: buildTimelineIndex(project), track };
};
export const widthsAt = async (p: ProjectV1, tUs: number): Promise<number[]> => (await overlayBitmapsAt(p, buildTimelineIndex(p), tUs, FRAME)).map((o) => o.width);
