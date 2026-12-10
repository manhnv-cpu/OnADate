// AC-024 through the real export service: a clip whose sound was detached exports with the beeps still on their flashes (3 events, offset
// <= 1 frame, NFR-005), and the sound is not doubled (mean level within 0.5 dB of the same clip exported without detaching; doubling is +6 dB).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { detachAudioCommand } from '../../../src/renderer/features/audio/detach-audio-command';
import { createProjectStore } from '../../../src/renderer/state/project-store';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { measureAvOffsetFrames } from '../../support/av-sync';
import { beepTimesSeconds, flashTimesSeconds } from '../media/av-sync-measure';
import { probeFacts, setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { meanVolumeDb } from './audio-analysis';

const S = 1_000_000;
/** Beep time minus flash time of each event, in frames, signed (the helper above keeps only the largest absolute value). */
const signedOffsetsFrames = (file: string): number[] => {
  const flashes = flashTimesSeconds(file, 30);
  return beepTimesSeconds(file).map((beep, i) => (beep - (flashes[i] ?? Number.NaN)) * 30);
};
let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

/** V1 holds a 30 s beepflash clip (with sound), A1 is empty. Default: the whole file from 0. `place`: source range and timeline start, in frames. */
function beepflashProject(place?: { sourceInFrame: number; sourceOutFrame: number; startFrame: number }): { project: ProjectV1; clipId: string } {
  const asset = h.asset('beepflash-1080p30-30s.mp4', { durationUs: 30 * S, hasAudio: true });
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const a1 = makeTrack('audio', { order: 1, name: 'A1' });
  const clip = makeClip({
    trackId: v1.id,
    assetId: asset.id,
    sourceInUs: frameToUs(place?.sourceInFrame ?? 0, 30),
    sourceOutUs: frameToUs(place?.sourceOutFrame ?? 900, 30),
    timelineStartUs: frameToUs(place?.startFrame ?? 0, 30),
  });
  return { project: makeProject({ assets: [asset], tracks: [v1, a1], clips: [clip] }), clipId: clip.id };
}

describe('export after "Tách audio" (AC-024)', () => {
  it('test_export_detached_audio_beepflash_30s_av_offset_le_1_frame', async () => {
    // Arrange: the same project exported as it is (reference level), and after the detach command in a real store
    const { project, clipId } = beepflashProject();
    const reference = await h.run(project, { out: 'beepflash-attached.mp4' });
    expect(reference.outcome).toMatchObject({ done: true });
    const store = createProjectStore();
    store.load(project, null);
    // Act
    expect(store.apply(detachAudioCommand(clipId)).ok).toBe(true);
    const detachedProject = store.getState().project;
    if (!detachedProject) throw new Error('no project in the store');
    const out = await h.run(detachedProject, { out: 'beepflash-detached.mp4' });
    // Assert: exported, still 30 s with sound, beeps on the flashes
    expect(out.outcome).toMatchObject({ done: true });
    const facts = probeFacts(out.output);
    expect(facts.video).toMatchObject({ nb_frames: 900 });
    expect(facts.audio).toBeDefined();
    const m = await measureAvOffsetFrames(out.output, 30);
    expect(m.events).toBe(3);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
    // Assert: not doubled, the level equals the one of the attached sound
    expect(Math.abs(meanVolumeDb(out.output) - meanVolumeDb(reference.output))).toBeLessThanOrEqual(0.5);
  }, 600_000);

  it('test_export_detached_audio_trimmed_clip_at_nonzero_start_av_offset_le_1_frame', async () => {
    // Arrange: source 5..21.67 s (frames 150..650, holds the beeps and flashes at 10 s and 20 s) placed at frame 217 (7.2333 s) on V1.
    // The same project exported without detaching is the reference: detaching must not move the sound by even one frame.
    const { project, clipId } = beepflashProject({ sourceInFrame: 150, sourceOutFrame: 650, startFrame: 217 });
    const reference = await h.run(project, { out: 'beepflash-trimmed-attached.mp4' });
    expect(reference.outcome).toMatchObject({ done: true });
    const store = createProjectStore();
    store.load(project, null);
    // Act
    expect(store.apply(detachAudioCommand(clipId)).ok).toBe(true);
    const detachedProject = store.getState().project;
    if (!detachedProject) throw new Error('no project in the store');
    const out = await h.run(detachedProject, { out: 'beepflash-trimmed-detached.mp4' });
    // Assert: exported with sound; the 2 beeps in the range sit on their 2 flashes (the leading gap is black and silent)
    expect(out.outcome).toMatchObject({ done: true });
    expect(probeFacts(out.output).audio).toBeDefined();
    const m = await measureAvOffsetFrames(out.output, 30);
    expect(m.events).toBe(2);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
    // Assert: each event is where it was before the detach (same pipeline, so the difference is 0; a 1 frame shift of the new clip measured 0.6 to 0.9, one 10 ms beep window is 0.3)
    const before = signedOffsetsFrames(reference.output);
    const after = signedOffsetsFrames(out.output);
    expect(after).toHaveLength(before.length);
    after.forEach((offset, i) => expect(Math.abs(offset - (before[i] ?? Number.NaN))).toBeLessThanOrEqual(0.35));
  }, 600_000);
});
