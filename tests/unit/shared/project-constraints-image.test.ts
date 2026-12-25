// T-111 (FR-005): an image asset is a picture without sound. It may sit on a video track only; an audio asset may no longer sit on a
// video track either (the old rule "video track => video asset" now reads "video track => visual asset").
import { describe, expect, it } from 'vitest';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import { validateProjectV1 } from '@shared/project/project-schema';
import type { MediaAsset } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';

const image = (mirrored?: boolean): MediaAsset =>
  makeAsset({ kind: 'image', probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 3000, height: 4000, isVfr: false, rotation: 90, videoCodec: 'mjpeg', hasAudio: false, ...(mirrored === undefined ? {} : { mirrored }) } });

function projectWith(asset: MediaAsset, trackKind: 'video' | 'audio', sourceOutUs = 1_406_000) {
  const track = makeTrack(trackKind);
  const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceInUs: 0, sourceOutUs });
  return { clip, project: makeProject({ assets: [asset], tracks: [track], clips: [clip] }) };
}

describe('projectConstraints with image assets', () => {
  it('test_constraints_image_clip_on_video_track_ok', () => {
    // Arrange: a 1.406 s clip and a 59 min clip of the same picture (the source never ends)
    const short = projectWith(image(), 'video');
    const long = projectWith(image(), 'video', 59 * 60 * 1_000_000);
    // Act + Assert
    expect(checkProjectConstraints(short.project)).toEqual([]);
    expect(checkProjectConstraints(long.project)).toEqual([]);
  });

  it('test_constraints_image_clip_on_audio_track_REF_MISSING', () => {
    // Arrange
    const { clip, project } = projectWith(image(), 'audio');
    // Act
    const violations = checkProjectConstraints(project);
    // Assert
    expect(violations).toEqual([expect.objectContaining({ code: 'REF_MISSING', entityId: clip.id })]);
  });

  it('test_constraints_audio_clip_on_video_track_REF_MISSING_and_video_on_audio_track_ok', () => {
    // Arrange
    const audioOnVideo = projectWith(makeAsset({ kind: 'audio' }), 'video');
    const videoOnAudio = projectWith(makeAsset(), 'audio');
    // Act + Assert: a video file's sound may still be placed on an audio track
    expect(checkProjectConstraints(audioOnVideo.project).map((v) => v.code)).toEqual(['REF_MISSING']);
    expect(checkProjectConstraints(videoOnAudio.project)).toEqual([]);
  });

  it('test_schema_v3_image_asset_with_and_without_mirrored_validates', () => {
    // Arrange
    const plain = projectWith(image(), 'video').project;
    const mirrored = projectWith(image(true), 'video').project;
    const badMirror = JSON.parse(JSON.stringify(mirrored)) as { assets: { probe: Record<string, unknown> }[] };
    if (badMirror.assets[0]) badMirror.assets[0].probe.mirrored = 'yes';
    // Act + Assert
    expect(validateProjectV1(plain).ok).toBe(true);
    expect(validateProjectV1(mirrored).ok).toBe(true);
    expect(validateProjectV1(badMirror).ok).toBe(false);
  });
});
