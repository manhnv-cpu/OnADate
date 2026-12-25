// T-111 (FR-005): an image clip is ONE picture looped for the clip's length. No seek (the source time means nothing), `-pattern_type none`
// on the input (a name holding %d must not read other files), then the same fps/trim/scale/pad as video, so export and still frame agree.
// EXIF orientation: spike branch A, ffmpeg's autorotate turns the decoded picture, so the chain adds no transpose/flip filter.
import { describe, expect, it } from 'vitest';
import { clipSourceChain } from '@shared/export-compiler/clip-source-chain';
import { compileExport } from '@shared/export-compiler/compile-export';
import { buildStillFramePass } from '@shared/export-compiler/still-frame-pass';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import { inputArgs } from '../../../../src/main/export/export-job-spec';
import { validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const imageAsset = () => makeAsset({ kind: 'image', originalPath: '/media/IMG_%03d.jpg', probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 3000, height: 4000, isVfr: false, rotation: 90, videoCodec: 'mjpeg', hasAudio: false } });
const image = { source: 'image' as const, inUs: 5_000_000, frames: 42, fps: 30 as const, width: 1080, height: 1920, pix: 'yuv420p' as const, durationUs: 1_400_000 };

describe('clipSourceChain image', () => {
  it('test_clipSourceChain_image_preArgs_loop_framerate_duration_pattern_none', () => {
    // Arrange + Act
    const chain = clipSourceChain(image);
    // Assert
    expect(chain.preArgs).toEqual(['-pattern_type', 'none', '-loop', '1', '-framerate', '30', '-t', '1.400000']);
  });

  it('test_clipSourceChain_image_has_no_seek', () => {
    // Arrange
    const video = clipSourceChain({ ...image, source: 'video' });
    // Act
    const chain = clipSourceChain(image);
    // Assert: no -ss and no fps start_time (frame 0 of the loop is the picture); from setpts on, the same filters as a video clip
    expect(chain.preArgs).not.toContain('-ss');
    expect(chain.filters.slice(0, 2)).toEqual(['fps=fps=30:eof_action=pass', 'trim=end_frame=42']);
    expect(chain.filters.slice(2)).toEqual(video.filters.slice(2));
    expect(clipSourceChain({ ...image, source: undefined })).toEqual(video); // video stays the default
  });

  it('test_clipSourceChain_image_orientation_filters_per_branch', () => {
    // Arrange + Act: branch A (spike 2026-12-17): ffmpeg applies EXIF 1..8 itself
    const chain = clipSourceChain(image);
    // Assert
    expect(chain.filters.join(',')).not.toMatch(/transpose|hflip|vflip|rotate/);
    expect(validateFilterScript(`[0:v]${chain.filters.join(',')}[v]`).ok).toBe(true);
  });

  it('test_buildSegmentPass_image_clip_input_kind_image', () => {
    // Arrange: 2 image clips of 1.406 s back to back on a 9:16 project, source in/out anywhere in the 60 min source
    const asset = imageAsset();
    const track = makeTrack('video');
    const clips = [0, 1].map((k) => makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: k * 1_406_000, sourceInUs: 600_000_000, sourceOutUs: 601_406_000 }));
    const project = makeProject({ settings: { aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 }, assets: [asset], tracks: [track], clips });
    // Act
    const r = compileExport({ project, presetId: 'vertical1080', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: asset.originalPath }, outputPartPath: '/out/x.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
    // Assert: inputs are image2 pictures, argv passes the spawn policy, and the clips have no audio pass
    if (!r.ok) throw new Error(r.error.code);
    const inputs = r.data.segments.flatMap((s) => s.inputs);
    expect(inputs.length).toBe(2);
    for (const input of inputs) {
      expect(input.kind).toBe('image');
      expect(input.preArgs.slice(0, 6)).toEqual(['-pattern_type', 'none', '-loop', '1', '-framerate', '30']);
      expect(input.preArgs).not.toContain('-ss');
      expect(inputArgs(input).slice(-6)).toEqual(['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'image2', '-i', '/media/IMG_%03d.jpg']);
      expect(validateFfmpegArgs(inputArgs(input))).toEqual({ ok: true });
    }
    expect(r.data.audio).toBeNull();
    expect(r.data.segments.reduce((n, s) => n + (s.expectFrames ?? 0), 0)).toBe(Math.round((2 * 1_406_000 * 30) / 1_000_000));
  });

  it('test_buildStillFramePass_image_uses_image_input', () => {
    // Arrange + Act: the preview's paused frame of an image clip, any source time
    const pass = buildStillFramePass({ path: '/media/IMG_%03d.jpg', sourceUs: 1_800_000_000, fps: 30, width: 1080, height: 1920, source: 'image' });
    const video = buildStillFramePass({ path: '/media/a.mp4', sourceUs: 1_000_000, fps: 30, width: 1080, height: 1920 });
    // Assert
    expect(pass.inputs).toEqual([{ path: '/media/IMG_%03d.jpg', kind: 'image', preArgs: ['-pattern_type', 'none', '-loop', '1', '-framerate', '30', '-t', '0.033333'] }]);
    expect(validateFfmpegArgs(pass.inputs.flatMap(inputArgs))).toEqual({ ok: true });
    expect(validateFilterScript(pass.filterGraph).ok).toBe(true);
    expect(video.inputs[0]?.kind).toBe('media');
    expect(pass.outputArgs).toEqual(video.outputArgs);
  });
});
