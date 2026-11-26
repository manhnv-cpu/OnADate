// Audit S-02 (T-046 fix round 1, PM ruling): compileExport refuses a pass that would open too many ffmpeg inputs (every input is a
// demuxer thread and decoder). 64 video inputs per segment pass, 256 audio inputs; the project schema is not changed.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { MAX_AUDIO_INPUTS, MAX_VIDEO_INPUTS_PER_SEGMENT } from '@shared/export-compiler/export-limits';
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const f = (n: number): number => frameToUs(n, 30);
type Track = ReturnType<typeof makeTrack>;

function compile(build: (tracks: Track[], assetId: string) => Clip[], trackCount = 1) {
  const asset = makeAsset();
  const tracks = Array.from({ length: trackCount }, (_, k) => makeTrack('video', { order: k }));
  const project: ProjectV1 = makeProject({ assets: [asset], tracks, clips: build(tracks, asset.id) });
  return compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/x.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
}
/** `count` clips of `lenF` frames back to back on `track`, starting at frame `fromF`. */
const run = (track: Track, assetId: string, count: number, lenF: number, fromF = 0, audio = false): Clip[] =>
  Array.from({ length: count }, (_, k) => makeClip({ trackId: track.id, assetId, timelineStartUs: f(fromF + k * lenF), sourceInUs: 0, sourceOutUs: f(lenF), audioEnabled: audio }));

describe('compileExport input caps', () => {
  it('test_compileExport_segment_with_64_video_inputs_compiles', () => {
    // Arrange + Act
    const r = compile(([t], a) => run(t as Track, a, MAX_VIDEO_INPUTS_PER_SEGMENT, 1));
    // Assert
    expect(r.ok).toBe(true);
    expect(r.ok && r.data.segments[0]?.inputs).toHaveLength(MAX_VIDEO_INPUTS_PER_SEGMENT);
  });

  it('test_compileExport_segment_with_65_video_inputs_is_refused_too_many_inputs', () => {
    // Arrange + Act
    const r = compile(([t], a) => run(t as Track, a, MAX_VIDEO_INPUTS_PER_SEGMENT + 1, 1));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'too-many-inputs' } } });
  });

  it('test_compileExport_inputs_of_all_video_tracks_in_one_window_count_together', () => {
    // Arrange: 2 tracks x 33 one-frame clips = 66 inputs in the same segment
    const r = compile(([a, b], id) => [...run(a as Track, id, 33, 1), ...run(b as Track, id, 33, 1)], 2);
    // Act + Assert
    expect(r).toMatchObject({ ok: false, error: { details: { reason: 'too-many-inputs' } } });
  });

  it('test_compileExport_many_clips_spread_over_many_segments_are_not_refused', () => {
    // Arrange: 100 clips of 3 s on one track (the S10 perf project): ~10 per 25 s segment, 100 audio inputs
    const r = compile(([t], a) => run(t as Track, a, 100, 90, 0, true));
    // Act + Assert
    expect(r.ok).toBe(true);
    expect(r.ok && r.data.segments.length).toBeGreaterThan(5);
    expect(r.ok && r.data.audio?.inputs).toHaveLength(100);
  });

  it('test_compileExport_256_audio_inputs_compile', () => {
    // Arrange: 256 clips of 1 s with audio: the video windows stay far below 64
    const r = compile(([t], a) => run(t as Track, a, MAX_AUDIO_INPUTS, 30, 0, true));
    // Act + Assert
    expect(r.ok).toBe(true);
    expect(r.ok && r.data.audio?.inputs).toHaveLength(MAX_AUDIO_INPUTS);
  });

  it('test_compileExport_257_audio_inputs_are_refused_too_many_inputs', () => {
    // Arrange + Act
    const r = compile(([t], a) => run(t as Track, a, MAX_AUDIO_INPUTS + 1, 30, 0, true));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'too-many-inputs' } } });
  });
});
