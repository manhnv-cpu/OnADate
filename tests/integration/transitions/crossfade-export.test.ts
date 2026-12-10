// AC-027 (export part): a 4K HEVC 30 fps clip crossfaded into a 1080p 60 fps H.264 clip, project 30 fps, preset 1080p. A 3 s + B 3 s - 1 s overlap
// = 5 s = 150 frames, rc 0. The flat background at (960,810) (RGB (128,160,128), YUV (146,117,115) in both fixtures) shows the blend: with colour on A
// its Y' is 206 (B 0.2, C 1.5), B stays 146, and the frame-k weight of the incoming clip is k/30 (xfade), i.e. 2 levels of Y per frame.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Effect, ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeProject, makeTrack, makeTransition, nextId } from '../../support/project-builder';
import { setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { ffprobeJson } from '../media/media-harness';
import { decodeYuvFrames, patchYuv } from './frame-analysis';

const S = 1_000_000;
const A_FIXTURE = 'coded-2160p30-hevc-vfr-60s.mp4';
const B_FIXTURE = 'coded-1080p60-h264-10s.mp4';
let h: ExportHarness;

const colourA: Effect[] = [{ id: nextId(), kind: 'colorAdjust', brightness: 0.2, contrast: 1.5, saturation: 0 }];

/** A = 4K clip (source 0-3 s) at 0, B = 1080p60 clip (source 0-3 s) at 2 s, crossfade 1 s. */
function crossfadeProject(effectsA: Effect[]): ProjectV1 {
  const a = h.asset(A_FIXTURE, { durationUs: 60 * S, width: 3840, height: 2160, hasAudio: false });
  const b = h.asset(B_FIXTURE, { hasAudio: false }); // both fixtures are silent (no audio stream)
  const v1 = makeTrack('video', { order: 0 });
  const clipA = makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 3 * S, effects: effectsA });
  const clipB = makeClip({ trackId: v1.id, assetId: b.id, timelineStartUs: 2 * S, sourceInUs: 0, sourceOutUs: 3 * S });
  const transition = makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: S });
  return makeProject({ assets: [a, b], tracks: [v1], clips: [clipA, clipB], transitions: [transition] });
}

async function exportFrames(effectsA: Effect[], out: string): Promise<{ file: string; frames: Buffer[] }> {
  const r = await h.run(crossfadeProject(effectsA), { out, presetId: '1080p' });
  if (!r.outcome.done) throw new Error(`export failed: ${r.outcome.error.code} ${JSON.stringify(r.outcome.error.details ?? {})}`);
  return { file: r.output, frames: decodeYuvFrames(r.output, 1920, 1080) };
}
const yAt = (frames: Buffer[], k: number): number => patchYuv(frames[k] ?? Buffer.alloc(0), 1920, 1080, 960, 810)[0];

describe('crossfade export (AC-027)', () => {
  beforeAll(() => {
    h = setupExportHarness();
  });
  afterAll(() => h.cleanup());

  it('test_export_crossfade_4k_hevc30_to_1080p60_rc0_150_frames_duration_5s_pm_1_frame', async () => {
    // Arrange + Act
    const { file, frames } = await exportFrames([], 'crossfade-plain.mp4');
    // Assert: 150 frames, the container's duration is 5 s within one frame (1/30 s)
    expect(frames.length).toBe(150);
    const duration = Number(ffprobeJson(file, 'format=duration').format.duration);
    expect(Math.abs(duration - 5)).toBeLessThanOrEqual(1 / 30);
  }, 600_000);

  it('test_export_crossfade_colour_A_patch_y_frame60_206_frame75_176_frame90_146_pm_3', async () => {
    // Arrange + Act: A with colour (0.2, 1.5, 0), B plain
    const { frames } = await exportFrames(colourA, 'crossfade-colour.mp4');
    // Assert: frame 60 is A alone (Y' = trunc((146-128)*1.5 + 179) = 206), frame 75 the half-way mix, frame 90 B alone (146)
    expect([60, 75, 90].map((k) => yAt(frames, k))).toEqual([expect.closeTo(206, -0.5), expect.closeTo(176, -0.5), expect.closeTo(146, -0.5)]);
  }, 600_000);

  it('test_export_crossfade_colour_A_ramp_y_is_linear_one_frame_of_weight_per_frame_pm_1', async () => {
    // Arrange + Act
    const { frames } = await exportFrames(colourA, 'crossfade-ramp.mp4');
    // Assert: Y(k) = 206 - 60 * clamp((k - 60) / 30, 0, 1) - 0.5 over frames 56..94. The measured values sit 0 to 1.1 below the ideal line (8-bit
    // rounding of the blend and the encoder), so the line is lowered by 0.5 and the window is ±1; a transition that starts or ends one frame off
    // moves the ramp by 2 levels, which this window sees.
    const off = Array.from({ length: 39 }, (_, i) => 56 + i).flatMap((k) => {
      const want = 206 - 60 * Math.min(1, Math.max(0, (k - 60) / 30)) - 0.5;
      return Math.abs(yAt(frames, k) - want) <= 1 ? [] : [`frame ${k}: got ${yAt(frames, k).toFixed(2)} want ${want.toFixed(2)}`];
    });
    expect(off).toEqual([]);
  }, 600_000);
});
