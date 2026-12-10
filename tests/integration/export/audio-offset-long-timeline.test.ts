// T-065 fix round 1: the audio pass puts a clip on its EXACT sample, however late it starts and whatever gain/fade it has. Real ffmpeg, the audio
// pass of a real compileExport (no video: the leading gap lives in the audio pass). The first fix (`aresample first_pts`) put the first sound of a
// clip 1 024 samples late once the gap passed 2^27 samples = 46.6 min (swresample: `Failed to compensate for timestamp delta`).
// Reference = the same clip at timeline 0 (no gap filter): a clip at N samples must read the same sound N samples later.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { SAMPLE_RATE, audioPassOf, firstSoundFrame, renderSlice } from './audio-pass-render';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

const FPS = 30;
interface Placed { sourceInFrame: number; sourceOutFrame: number; startFrame: number; gainDb?: number; fadeInUs?: number }

/** One beepflash-30s clip on V1; the source has a 100 ms beep at 0, 10 and 20 s. Returns the project and its audio pass. */
function passOf(p: Placed) {
  const asset = h.asset('beepflash-1080p30-30s.mp4', { durationUs: 30_000_000, hasAudio: true });
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: frameToUs(p.sourceInFrame, FPS), sourceOutUs: frameToUs(p.sourceOutFrame, FPS), timelineStartUs: frameToUs(p.startFrame, FPS), gainDb: p.gainDb ?? 0, fadeInUs: p.fadeInUs ?? 0 });
  const project: ProjectV1 = makeProject({ assets: [asset], tracks: [v1], clips: [clip] });
  return audioPassOf(project, [asset]);
}

describe('export audio at a long timeline position', () => {
  it('test_export_audio_clip_at_50_min_starts_on_its_exact_sample', () => {
    // Arrange: source 10.0..12.0 s, so the 100 ms beep is the very first sound of the clip (the first fix damaged the first ~1 000 samples of a clip
    // placed past 2^27 samples = 46.6 min); placed at 50 min = 3 000 s = 144 000 000 samples
    const gapSamples = 3_000 * SAMPLE_RATE;
    const late = passOf({ sourceInFrame: 300, sourceOutFrame: 360, startFrame: 3_000 * FPS });
    const atZero = passOf({ sourceInFrame: 300, sourceOutFrame: 360, startFrame: 0 });
    // Act: 2 s of the mix from 0.1 s before the clip (late) and from the timeline start (reference)
    const before = 4_800;
    const lateOnset = firstSoundFrame(renderSlice(late, gapSamples - before, gapSamples + 2 * SAMPLE_RATE));
    const refOnset = firstSoundFrame(renderSlice(atZero, 0, 2 * SAMPLE_RATE));
    // Assert: both found the beep, and the late one sits exactly `before` samples further in: the clip started on sample 144 000 000, not one off
    expect(refOnset).toBeGreaterThanOrEqual(0);
    expect(lateOnset).toBe(refOnset + before);
  }, 300_000);

  it('test_export_audio_clip_with_gain_and_fade_in_at_10_s_reads_the_same_sound_as_at_0_and_the_gap_is_silent', () => {
    // Arrange: source 9.5..13.5 s with -6 dB and a 1 s fade-in (the beep at 0.5 s is half-faded); placed at 10 s = 480 000 samples
    const place = (startFrame: number) => passOf({ sourceInFrame: 285, sourceOutFrame: 405, startFrame, gainDb: -6, fadeInUs: 1_000_000 });
    const at10 = place(300);
    const at0 = place(0);
    const clipSamples = 2 * SAMPLE_RATE;
    // Act
    const gap = renderSlice(at10, 0, 10 * SAMPLE_RATE);
    const sound = renderSlice(at10, 10 * SAMPLE_RATE, 10 * SAMPLE_RATE + clipSamples);
    const reference = renderSlice(at0, 0, clipSamples);
    // Assert: the gap is digital silence, and gain + fade (which count from the clip's own 0) are the same bits as without the gap
    expect(gap.every((v) => v === 0)).toBe(true);
    expect(sound.length).toBe(reference.length);
    expect(sound.every((v, i) => v === reference[i])).toBe(true);
    expect(reference.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0)).toBeGreaterThan(0.01); // the beep is in there, not two silent slices that match
  }, 300_000);
});
