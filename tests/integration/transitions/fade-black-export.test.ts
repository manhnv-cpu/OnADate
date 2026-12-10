// AC-028 (export part): a clip with a 1 s fade from black and a 1 s fade to black (30 fps) starts and ends black, brightens over its first
// 30 frames and darkens over its last 30. `fade` runs with nb_frames = N - 1, so frame 0 and the last frame are black (D4).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Effect, ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeProject, makeTrack, makeTransition, nextId } from '../../support/project-builder';
import { setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { decodeYuvFrames, meanLuma } from './frame-analysis';

const S = 1_000_000;
let h: ExportHarness;
let lumas: number[];

/** One 3 s clip of the coded 1080p30 fixture (source 0-3 s) with a 1 s fade from black and a 1 s fade to black; `effects` = its colour. */
function fadeProject(effects: Effect[] = []): ProjectV1 {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v1 = makeTrack('video', { order: 0 });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 3 * S, effects });
  const transitions = [
    makeTransition({ trackId: v1.id, kind: 'fadeFromBlack', fromClipId: null, toClipId: clip.id, durationUs: S }),
    makeTransition({ trackId: v1.id, kind: 'fadeToBlack', fromClipId: clip.id, toClipId: null, durationUs: S }),
  ];
  return makeProject({ assets: [asset], tracks: [v1], clips: [clip], transitions });
}

describe('fade to and from black export (AC-028)', () => {
  beforeAll(async () => {
    h = setupExportHarness();
    const r = await h.run(fadeProject(), { out: 'fade.mp4', presetId: '1080p' });
    if (!r.outcome.done) throw new Error(`export failed: ${r.outcome.error.code} ${JSON.stringify(r.outcome.error.details ?? {})}`);
    lumas = decodeYuvFrames(r.output, 1920, 1080).map((f) => meanLuma(f, 1920, 1080));
  }, 600_000);
  afterAll(() => h.cleanup());

  it('test_export_fade_first_and_last_frame_mean_luma_le_20', () => {
    // Arrange: 90 frames of the clip
    // Act + Assert
    expect(lumas.length).toBe(90);
    expect(lumas[0]).toBeLessThanOrEqual(20);
    expect(lumas[89]).toBeLessThanOrEqual(20);
  });

  it('test_export_fade_luma_non_decreasing_frames_0_29_non_increasing_frames_60_89', () => {
    // Arrange + Act: step[k] = luma(k + 1) - luma(k); the moving stripes of the fixture change a frame's mean by a fraction of a level, so 0.5 of slack
    const steps = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => (lumas[from + i + 1] ?? 0) - (lumas[from + i] ?? 0));
    // Assert: rising over the first 30 frames (at least 80 levels from first to 30th), falling over the last 30
    expect(steps(0, 29).filter((d) => d < -0.5)).toEqual([]);
    expect(steps(60, 89).filter((d) => d > 0.5)).toEqual([]);
    expect((lumas[29] ?? 0) - (lumas[0] ?? 0)).toBeGreaterThanOrEqual(80);
    expect((lumas[60] ?? 0) - (lumas[89] ?? 0)).toBeGreaterThanOrEqual(80);
  });

  it('test_export_fade_middle_frames_are_untouched_picture', () => {
    // Arrange + Act: frames 30..59 are outside both fades
    const middle = lumas.slice(30, 60);
    // Assert: the picture's own mean (it moves within about 5 levels with the fixture's stripes), far brighter than the black ends (16)
    expect(Math.max(...middle) - Math.min(...middle)).toBeLessThan(8);
    expect(Math.min(...middle)).toBeGreaterThan(100);
  });

  it('test_export_fade_with_brightened_colour_first_and_last_frame_still_black', async () => {
    // Arrange: brightness +0.25 lifts black to Y 96. Colour first, THEN the fade to black (the preview's order), so the ends stay black;
    // fade first and colour after would leave them grey (mutant X1b)
    const bright: Effect[] = [{ id: nextId(), kind: 'colorAdjust', brightness: 0.25, contrast: 1, saturation: 1 }];
    // Act
    const r = await h.run(fadeProject(bright), { out: 'fade-colour.mp4', presetId: '1080p' });
    if (!r.outcome.done) throw new Error(`export failed: ${r.outcome.error.code}`);
    const luma = decodeYuvFrames(r.output, 1920, 1080).map((f) => meanLuma(f, 1920, 1080));
    // Assert: the ends are black, the middle is the brightened picture (brighter than the plain one's ~123)
    expect(luma[0]).toBeLessThanOrEqual(20);
    expect(luma[89]).toBeLessThanOrEqual(20);
    expect(luma[45]).toBeGreaterThan(150);
  }, 600_000);
});
