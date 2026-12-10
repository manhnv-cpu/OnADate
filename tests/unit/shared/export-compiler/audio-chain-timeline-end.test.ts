// S-02 (security audit T-065): the timeline ends where the PICTURE ends (`timelineDurationUs`), so a hostile or odd project can hold an audio clip
// far past it (`timelineStartUs = 1e14`). The audio pass keeps only what can be heard: a clip that starts at or after the end is dropped, one that
// runs past it is cut at the end, and a leading gap above 60 min of samples is refused. No FFmpeg: the graph is data.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { Result } from '@shared/ipc-contract';
import type { Clip } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

/** V1 holds one muted-audio picture clip of `videoSeconds`; A1 holds the given audio clips (the picture clip contributes no sound, so only A1 is under test). */
function compileWith(videoSeconds: number, audio: (a1: string, asset: string) => Clip[]): Result<ExportPlan> {
  const asset = makeAsset({ probe: { ...makeAsset().probe, durationUs: 7_200 * S } });
  const v1 = makeTrack('video', { order: 0 });
  const a1 = makeTrack('audio');
  const picture = makeClip({ trackId: v1.id, assetId: asset.id, sourceOutUs: videoSeconds * S, audioEnabled: false });
  const project = makeProject({ assets: [asset], tracks: [v1, a1], clips: [picture, ...audio(a1.id, asset.id)] });
  return compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.m4a' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
}
const reasonOf = (r: Result<ExportPlan>): string | undefined => (r.ok ? undefined : (r.error.details as { reason?: string } | undefined)?.reason);

describe('audio pass against the end of the timeline', () => {
  it('test_compileExport_audio_clip_starting_after_the_picture_ends_has_no_input_and_no_delay', () => {
    // Arrange: 1 s of picture, an audio clip at 1e14 us (it would be a 4.8e15-sample gap)
    // Act
    const r = compileWith(1, (a1, asset) => [makeClip({ trackId: a1, assetId: asset, timelineStartUs: 1e14, sourceOutUs: 2 * S })]);
    // Assert: the compile succeeds and nothing of the clip is left: no audio pass at all
    expect(r.ok).toBe(true);
    expect(r.ok ? r.data.audio : 'refused').toBeNull();
  });

  it('test_compileExport_audio_clip_starting_exactly_at_the_end_is_dropped', () => {
    // Arrange + Act: the clip would start on the first frame after the last picture frame
    const r = compileWith(4, (a1, asset) => [makeClip({ trackId: a1, assetId: asset, timelineStartUs: 4 * S, sourceOutUs: 2 * S })]);
    // Assert
    expect(r.ok ? r.data.audio : 'refused').toBeNull();
  });

  it('test_compileExport_audio_clip_running_past_the_end_is_cut_at_the_end_and_keeps_its_gap', () => {
    // Arrange: picture 4 s, audio clip 3 s..7 s with a 1 s fade-out
    // Act
    const r = compileWith(4, (a1, asset) => [makeClip({ trackId: a1, assetId: asset, timelineStartUs: 3 * S, sourceOutUs: 4 * S, fadeOutUs: 1 * S })]);
    const audio = r.ok ? r.data.audio : null;
    // Assert: only the 1 s that is heard is read; the fade-out stays at the clip's own end (3 s into the clip), which is past the cut
    expect(audio?.inputs[0]?.preArgs).toEqual(['-ss', '0.000000', '-t', '1.000000']);
    expect(audio?.filterGraph).toContain('afade=t=out:st=3.000000:d=1.000000:curve=tri,adelay=delays=144000S:all=1,asetpts=expr=N/SR/TB');
    expect(audio?.filterGraph).toContain('atrim=end=4.000000');
  });

  it('test_compileExport_audio_clip_past_the_end_among_audible_clips_only_that_clip_is_dropped', () => {
    // Arrange: one clip inside the picture, one far outside
    const r = compileWith(4, (a1, asset) => [
      makeClip({ trackId: a1, assetId: asset, timelineStartUs: 1 * S, sourceOutUs: 1 * S }),
      makeClip({ trackId: a1, assetId: asset, timelineStartUs: 1e14, sourceOutUs: 1 * S }),
    ]);
    // Act
    const audio = r.ok ? r.data.audio : null;
    // Assert
    expect(audio?.inputs).toHaveLength(1);
    expect(audio?.filterGraph).toContain('amix=inputs=1:');
    expect(audio?.filterGraph).not.toContain('4800000000000000');
  });

  it('test_compileExport_audio_gap_of_exactly_60_minutes_of_samples_is_allowed', () => {
    // Arrange: picture 61 min, audio clip at 3600 s = 172 800 000 samples (the ceiling)
    // Act
    const r = compileWith(3_660, (a1, asset) => [makeClip({ trackId: a1, assetId: asset, timelineStartUs: 3_600 * S, sourceOutUs: 1 * S })]);
    // Assert
    expect(r.ok ? r.data.audio?.filterGraph : 'refused').toContain('adelay=delays=172800000S:all=1');
  });

  it('test_compileExport_audio_gap_above_60_minutes_of_samples_is_refused_with_a_typed_error', () => {
    // Arrange: a picture longer than 60 min (compile does not check the project limit) and a clip at 3601 s = 172 848 000 samples
    // Act
    const r = compileWith(3_700, (a1, asset) => [makeClip({ trackId: a1, assetId: asset, timelineStartUs: 3_601 * S, sourceOutUs: 1 * S })]);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(reasonOf(r)).toBe('audio-gap-too-long');
  });
});
