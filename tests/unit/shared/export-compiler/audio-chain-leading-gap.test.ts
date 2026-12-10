// T-065: the leading gap of an audio clip is written as a streaming `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB` (N in samples at 48 kHz).
// `aresample=async=1:first_pts=-N` (first fix) held the whole gap in RAM (2.7 GB at 60 min) and broke from ~47 min; the old ms `adelay` lost its
// silence in FFmpeg 9.0.2 (unset pts + `atrim`). The `asetpts` after `adelay` gives the silence frames real pts. No FFmpeg here: the graph is data.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;
interface Placed { sourceInUs: number; sourceOutUs: number; timelineStartUs: number }

function audioGraph(clips: Placed[]): string {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0 });
  const project = makeProject({ assets: [asset], tracks: [v1], clips: clips.map((c) => makeClip({ trackId: v1.id, assetId: asset.id, ...c })) });
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  if (!r.ok || !r.data.audio) throw new Error('no audio pass');
  return r.data.audio.filterGraph ?? '';
}

describe('audio pass leading gap', () => {
  it('test_compileExport_audio_clip_at_nonzero_start_pads_with_streaming_adelay_in_samples', () => {
    // Arrange: source 8.5 s (frame 255, off a 1 s keyframe) placed at frame 217 = 7 233 333 us -> 347 199.98 samples -> 347 200
    const startUs = frameToUs(217, 30);
    // Act
    const graph = audioGraph([{ sourceInUs: frameToUs(255, 30), sourceOutUs: frameToUs(675, 30), timelineStartUs: startUs }]);
    // Assert
    expect(graph).toContain('adelay=delays=347200S:all=1,asetpts=expr=N/SR/TB');
    expect(graph).not.toContain('first_pts');
    expect(graph).not.toContain('async=1');
    expect(validateFilterScript(graph).ok).toBe(true);
  });

  it('test_compileExport_audio_leading_gap_filters_come_after_the_gain_and_fade_stage_of_the_clip', () => {
    // Arrange + Act: a faded clip, so the clip chain holds volume/afade (their `st` counts from the clip's own 0)
    const asset = makeAsset();
    const a1 = makeTrack('audio');
    const clip = makeClip({ trackId: a1.id, assetId: asset.id, sourceOutUs: 3 * S, timelineStartUs: 1 * S, gainDb: -6, fadeOutUs: 1 * S });
    const r = compileExport({ project: makeProject({ assets: [asset], tracks: [a1], clips: [clip] }), presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.m4a' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
    const graph = r.ok ? (r.data.audio?.filterGraph ?? '') : '';
    // Assert
    expect(graph.indexOf('afade=')).toBeGreaterThan(-1);
    expect(graph.indexOf('adelay=delays=48000S:all=1,asetpts=expr=N/SR/TB')).toBeGreaterThan(graph.indexOf('afade='));
  });

  it('test_compileExport_audio_clip_at_timeline_start_has_no_leading_gap_filter', () => {
    // Arrange + Act
    const graph = audioGraph([{ sourceInUs: 0, sourceOutUs: 3 * S, timelineStartUs: 0 }]);
    // Assert: nothing to pad (`adelay=delays=0S` would be refused by the validator anyway); the clip chain ends after the sample format
    expect(graph).not.toContain('adelay');
    expect(graph).not.toContain('N/SR/TB');
    expect(graph).not.toContain('first_pts');
    expect(validateFilterScript(graph).ok).toBe(true);
  });

  it('test_compileExport_audio_amix_output_is_rebased_to_pts_zero_before_pad_and_trim', () => {
    // Arrange + Act
    const graph = audioGraph([{ sourceInUs: 0, sourceOutUs: 3 * S, timelineStartUs: 1 * S }]);
    // Assert: amix output pts must start at 0 so atrim=end counts from the timeline start
    expect(graph).toContain('amix=inputs=1:normalize=0:duration=longest,asetpts=expr=PTS-STARTPTS,apad,atrim=end=4.000000');
  });

  it('test_compileExport_audio_two_clips_each_get_their_own_adelay_from_their_timeline_start', () => {
    // Arrange: clip A starts at 1 s, clip B at 10 s (both with an off-keyframe source start)
    const graph = audioGraph([
      { sourceInUs: 8_500_000, sourceOutUs: 14 * S, timelineStartUs: 1 * S },
      { sourceInUs: 19_500_000, sourceOutUs: 24 * S, timelineStartUs: 10 * S },
    ]);
    // Act + Assert
    expect(graph).toContain('adelay=delays=48000S:all=1,asetpts=expr=N/SR/TB[l0]');
    expect(graph).toContain('adelay=delays=480000S:all=1,asetpts=expr=N/SR/TB[l1]');
    expect(graph).toContain('amix=inputs=2:');
    expect(validateFilterScript(graph).ok).toBe(true);
  });

  it('test_compileExport_audio_start_one_frame_in_rounds_to_whole_samples', () => {
    // Arrange: frame 1 at 30 fps = 33 333 us = 1 599.98 samples (the grid puts every start on a frame, so this is the smallest non-zero gap)
    const graph = audioGraph([{ sourceInUs: 0, sourceOutUs: 3 * S, timelineStartUs: frameToUs(1, 30) }]);
    // Act + Assert: the first `adelay` (ms) rounded to 33 ms (1 584 samples); the sample count is exact
    expect(graph).toContain('adelay=delays=1600S:all=1');
  });
});
