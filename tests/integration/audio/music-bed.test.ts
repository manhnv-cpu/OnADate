// AC-022: a 7 min music file on a 5 min picture. The exported audio is as long as the picture (the music is cut, FR-019) and the music
// is MIXED with the picture's own sound, not replacing it. Real export service, real fixtures (`npm run fixtures:gen`).
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { allowRead } from '../../../src/main/security/path-guard';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { decodePcmS16Stereo, rmsDbfs, streamDurationsS } from './audio-analysis';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());
const S = 1_000_000;
const FIXTURES = resolve(__dirname, '../../fixtures/media/generated');

describe('music bed under a video (AC-022)', () => {
  it('test_export_music_7min_on_5min_video_audio_len_eq_video_pm_1_frame_and_mixed', async () => {
    // Arrange: V1 = 300 s beepflash (a beep in the first 0.1 s of every 10 s, with sound); A1 = 420 s music from 0
    const video = makeAsset({ originalPath: allowRead(resolve(FIXTURES, 'beepflash-1080p30-vfr-5min.mp4')) });
    video.probe = { ...video.probe, durationUs: 300 * S, hasAudio: true };
    const music = makeAsset({ kind: 'audio', originalPath: allowRead(resolve(FIXTURES, 'music-7min.m4a')) });
    music.fingerprint.durationUs = 420 * S;
    music.probe = { durationUs: 420 * S, isVfr: false, rotation: 0, hasAudio: true, audioCodec: 'aac', sampleRate: 48000, channels: 2 };
    const v1 = makeTrack('video', { order: 0 });
    const a1 = makeTrack('audio', { order: 1 });
    const project = makeProject({
      assets: [video, music],
      tracks: [v1, a1],
      clips: [makeClip({ trackId: v1.id, assetId: video.id, sourceOutUs: frameToUs(9000, 30) }), makeClip({ trackId: a1.id, assetId: music.id, sourceOutUs: 420 * S })],
    });
    // Act
    const { outcome, output } = await h.run(project, { out: 'music-bed.mp4' });
    // Assert: same length as the picture, to one frame
    expect(outcome).toMatchObject({ done: true });
    const d = streamDurationsS(output);
    expect(Math.abs(d.audio - d.video)).toBeLessThanOrEqual(1 / 30);
    // Assert: mixed. At t the picture's beep plays over the music; 2 s later (the same phase of the music's 0.5 Hz tremolo) only the music does
    const pcm = decodePcmS16Stereo(output);
    for (const t of [10, 150, 290]) {
      const withBeep = rmsDbfs(pcm, t, t + 0.1);
      const musicOnly = rmsDbfs(pcm, t + 2, t + 2.1);
      expect(withBeep, `beep + music at ${t} s vs music alone`).toBeGreaterThanOrEqual(musicOnly + 2);
      expect(musicOnly, `the music is audible at ${t + 2} s`).toBeGreaterThan(-35);
    }
  }, 600_000);
});
