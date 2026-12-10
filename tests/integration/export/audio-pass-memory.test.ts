// T-065 fix round 1 / audit S-01: the leading gap of a clip is streamed, so ffmpeg's memory does not grow with how late the clip starts. The first
// fix (`aresample=async=1:first_pts=-N`) held the whole gap in RAM: 1.5 GB for 8 clips at 1..8 min, 2.7 GB for one at 60 min. Real ffmpeg, the
// audio pass of a real compileExport rendered to the null muxer; peak RSS sampled from `ps`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { audioPassOf, peakRssMegabytes } from './audio-pass-render';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

const FPS = 30;
const MB_LIMIT = 100;

describe('export audio pass memory', () => {
  it('test_export_audio_eight_clips_spread_over_8_min_peak_rss_below_100mb', async () => {
    // Arrange: eight 2 s clips on V1 at minutes 1..8 (the gaps add up to 36 min of silence = 1.7e8 samples per mix)
    const asset = h.asset('beepflash-1080p30-30s.mp4', { durationUs: 30_000_000, hasAudio: true });
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    const clips = Array.from({ length: 8 }, (_v, k) => makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: frameToUs(285, FPS), sourceOutUs: frameToUs(345, FPS), timelineStartUs: frameToUs((k + 1) * 60 * FPS, FPS) }));
    const pass = audioPassOf(makeProject({ assets: [asset], tracks: [v1], clips }), [asset]);
    // Act
    const peakMb = await peakRssMegabytes(pass);
    // Assert: measured ~10 MB with `adelay` (a 1.5 GB peak with the first fix); the limit leaves room for the 8 demuxers and decoders
    expect(pass.inputs).toHaveLength(8);
    expect(peakMb).toBeGreaterThan(1); // it was measured: ps saw the process
    expect(peakMb).toBeLessThan(MB_LIMIT);
  }, 300_000);
});
