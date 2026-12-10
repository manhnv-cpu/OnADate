// T-065: a clip whose source start is NOT on a keyframe, placed later on the timeline, keeps its sound on its picture. FFmpeg 9.0.2
// `adelay` lost its leading silence when the input `-ss` was >= 2048 samples past a keyframe (beepflash has one every 1 s), so the sound of
// beepflash 255..675 @217 ended 14.02 s long instead of 21.23 s and played 216 frames early. Real ffmpeg, real export service.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { measureAvOffsetFrames } from '../../support/av-sync';
import { ffprobeJson } from '../media/media-harness';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

const FRAME_S = 1 / 30;
interface Placed { sourceInFrame: number; sourceOutFrame: number; startFrame: number }

/** V1 holds beepflash-30s clips at the given source ranges / timeline starts, in frames (the beeps and flashes are at source 0, 10 and 20 s). */
function beepflashProject(places: Placed[]): ProjectV1 {
  const asset = h.asset('beepflash-1080p30-30s.mp4', { durationUs: 30_000_000, hasAudio: true });
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const clips = places.map((p) => makeClip({ trackId: v1.id, assetId: asset.id, sourceInUs: frameToUs(p.sourceInFrame, 30), sourceOutUs: frameToUs(p.sourceOutFrame, 30), timelineStartUs: frameToUs(p.startFrame, 30) }));
  return makeProject({ assets: [asset], tracks: [v1], clips });
}

/** Duration in seconds of the video and of the audio stream of the exported file. */
function streamDurations(file: string): { video: number; audio: number } {
  const j = ffprobeJson(file, 'stream=codec_type,duration');
  const of = (t: string): number => Number(j.streams.find((s) => s.codec_type === t)?.duration);
  return { video: of('video'), audio: of('audio') };
}

describe('export audio of a clip trimmed off a keyframe', () => {
  it('test_export_audio_clip_trimmed_off_keyframe_at_nonzero_start_av_offset_le_1_frame', async () => {
    // Arrange: source frames 255..675 (8.5 s, off the 1 s keyframes) placed at frame 217 (7.2333 s): 2 beeps (10 s, 20 s) and 2 flashes
    const project = beepflashProject([{ sourceInFrame: 255, sourceOutFrame: 675, startFrame: 217 }]);
    // Act
    const { outcome, output } = await h.run(project, { out: 'offkeyframe-one.mp4' });
    // Assert: the sound is as long as the picture (637 frames) and each beep sits on its flash
    expect(outcome).toMatchObject({ done: true });
    const d = streamDurations(output);
    expect(Math.abs(d.audio - d.video)).toBeLessThanOrEqual(FRAME_S);
    const m = await measureAvOffsetFrames(output, 30);
    expect(m.events).toBe(2);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
  }, 600_000);

  it('test_export_audio_two_clips_off_keyframe_each_keeps_its_timeline_position', async () => {
    // Arrange: clip A source 8.5..14 s at 1 s (its beep: source 10 s -> timeline 2.5 s), clip B source 19.5..24 s at 10 s (beep: source 20 s -> 10.5 s)
    const project = beepflashProject([
      { sourceInFrame: 255, sourceOutFrame: 420, startFrame: 30 },
      { sourceInFrame: 585, sourceOutFrame: 720, startFrame: 300 },
    ]);
    // Act
    const { outcome, output } = await h.run(project, { out: 'offkeyframe-two.mp4' });
    // Assert: both beeps survive, each on its flash, and the sound ends with the picture (435 frames)
    expect(outcome).toMatchObject({ done: true });
    const d = streamDurations(output);
    expect(Math.abs(d.audio - d.video)).toBeLessThanOrEqual(FRAME_S);
    const m = await measureAvOffsetFrames(output, 30);
    expect(m.events).toBe(2);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
  }, 600_000);
});
