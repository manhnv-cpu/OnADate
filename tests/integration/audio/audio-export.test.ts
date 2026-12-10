// AC-023 (clip gain -6 dB is 6 dB quieter in the file; only a muted clip means no audio stream) and AC-025 (a 1 s fade in and out
// of a steady sine leaves the first and last 10 ms near silent and the first second rising), through the real export service.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Clip, MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { probeFacts, setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { decodePcmS16Stereo, meanVolumeDb, rmsDbfs } from './audio-analysis';

let h: ExportHarness;
let asset: MediaAsset;
beforeAll(() => {
  h = setupExportHarness();
  asset = h.asset('sine-1khz-10s.wav');
  asset.kind = 'audio';
  asset.fingerprint.durationUs = 10 * S;
  asset.probe = { durationUs: 10 * S, isVfr: false, rotation: 0, hasAudio: true, audioCodec: 'pcm_s16le', sampleRate: 48000, channels: 1 };
});
afterAll(() => h.cleanup());
const S = 1_000_000;
const T = 10; // seconds: the end of the clip on the timeline, NOT the end of the AAC file (docs/TECHNICAL_DESIGN.md:100)

/** The 10 s sine as one clip (0..10 s) on an audio track; `track` and `clip` override the defaults. */
function sineProject(clip: Partial<Clip> = {}, muted = false): ProjectV1 {
  const a1 = makeTrack('audio', { muted });
  return makeProject({ assets: [asset], tracks: [a1], clips: [makeClip({ trackId: a1.id, assetId: asset.id, sourceOutUs: 10 * S, ...clip })] });
}
async function exportTo(project: ProjectV1, out: string): Promise<string> {
  const r = await h.run(project, { out });
  expect(r.outcome).toMatchObject({ done: true });
  return r.output;
}

describe('export gain and mute (AC-023)', () => {
  it('test_export_clip_gain_minus6_mean_volume_6_pm_0_5_db_below_0db', async () => {
    // Arrange + Act: the same clip at 0 dB and at -6 dB
    const unity = await exportTo(sineProject(), 'gain-0db.mp4');
    const quiet = await exportTo(sineProject({ gainDb: -6 }), 'gain-minus6db.mp4');
    // Assert
    const delta = meanVolumeDb(unity) - meanVolumeDb(quiet);
    expect(Math.abs(delta - 6)).toBeLessThanOrEqual(0.5);
  }, 300_000);

  it('test_export_only_clip_on_muted_track_has_no_audio_stream', async () => {
    // Arrange: Q-S1, nothing audible means no audio pass and no anullsrc
    // Act
    const out = await exportTo(sineProject({}, true), 'muted.mp4');
    // Assert
    const facts = probeFacts(out);
    expect(facts.audio).toBeUndefined();
    expect(facts.video).toBeDefined();
  }, 300_000);
});

describe('export fade (AC-025)', () => {
  it('test_export_sine_fade_1s_first_last_10ms_below_minus50_first_second_rising', async () => {
    // Arrange + Act: 1 s fade in, 1 s fade out
    const out = await exportTo(sineProject({ fadeInUs: 1 * S, fadeOutUs: 1 * S }), 'fade.mp4');
    const pcm = decodePcmS16Stereo(out);
    // Assert: the window at T is inside the audio (not in AAC padding past the clip)
    expect(pcm.length / 2 / 48_000).toBeGreaterThanOrEqual(T);
    expect(rmsDbfs(pcm, 0, 0.01)).toBeLessThan(-50);
    expect(rmsDbfs(pcm, T - 0.01, T)).toBeLessThan(-50);
    const rising = Array.from({ length: 10 }, (_, i) => rmsDbfs(pcm, i / 10, (i + 1) / 10));
    rising.slice(1).forEach((db, i) => expect(db, `window ${i + 1} must be louder than window ${i}`).toBeGreaterThan(rising[i] ?? Infinity));
    const falling = Array.from({ length: 10 }, (_, i) => rmsDbfs(pcm, T - 1 + i / 10, T - 1 + (i + 1) / 10));
    falling.slice(1).forEach((db, i) => expect(db, `fade-out window ${i + 1} must be quieter than window ${i}`).toBeLessThan(falling[i] ?? -Infinity));
    expect(rmsDbfs(pcm, 5, 5.1)).toBeGreaterThan(-30);
  }, 300_000);
});
