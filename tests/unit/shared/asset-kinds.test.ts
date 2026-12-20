import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_CLIP_US, IMAGE_SOURCE_DURATION_US, isVisualAsset, placedLengthUs } from '@shared/project/asset-kinds';
import { MAX_TIMELINE_US } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset } from '../../support/project-builder';

const imageAsset = () => makeAsset({ kind: 'image', probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 4000, height: 3000, isVfr: false, rotation: 0, videoCodec: 'mjpeg', hasAudio: false } });

describe('assetKinds', () => {
  it('test_assetKinds_placedLength_image_is_3s_on_frame_grid', () => {
    // Arrange
    const asset = imageAsset();
    // Act
    const at30 = placedLengthUs(asset, 30);
    const at60 = placedLengthUs(asset, 60);
    // Assert: 3 s is a whole number of frames at both rates (FR-005 default length), whatever the 60 min source says
    expect(DEFAULT_IMAGE_CLIP_US).toBe(3_000_000);
    expect(at30).toBe(frameToUs(90, 30));
    expect(at60).toBe(frameToUs(180, 60));
    expect(IMAGE_SOURCE_DURATION_US).toBe(MAX_TIMELINE_US);
  });

  it('test_assetKinds_placedLength_video_is_whole_frames_of_probe', () => {
    // Arrange: 10.01 s at 30 fps = 300.3 frames, the partial tail frame is dropped
    const video = makeAsset({ probe: { ...makeAsset().probe, durationUs: 10_010_000 } });
    const audio = makeAsset({ kind: 'audio', probe: { durationUs: 20_000, isVfr: false, rotation: 0, hasAudio: true } });
    // Act + Assert
    expect(placedLengthUs(video, 30)).toBe(10_000_000);
    expect(placedLengthUs(audio, 30)).toBe(20_000); // shorter than one frame: kept as is (same rule as the timeline)
  });

  it('test_assetKinds_isVisualAsset_video_and_image_not_audio', () => {
    // Arrange + Act + Assert
    expect([isVisualAsset({ kind: 'video' }), isVisualAsset({ kind: 'image' }), isVisualAsset({ kind: 'audio' })]).toEqual([true, true, false]);
  });
});
