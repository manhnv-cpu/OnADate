// A still-picture asset as the import makes it (T-111): kind 'image', a 60 min stand-in duration, no audio, no frame rate.
import { IMAGE_SOURCE_DURATION_US } from '../../src/shared/project/asset-kinds';
import type { MediaAsset } from '../../src/shared/project/project-types';
import { makeAsset } from './project-builder';

export function makeImageAsset(o: Partial<MediaAsset> = {}): MediaAsset {
  return makeAsset({
    kind: 'image',
    originalPath: '/media/photo.jpg',
    fingerprint: { sizeBytes: 1_000_000, headTailSha256: 'a'.repeat(64), durationUs: IMAGE_SOURCE_DURATION_US },
    probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 4000, height: 3000, isVfr: false, rotation: 0, videoCodec: 'mjpeg', hasAudio: false },
    ...o,
  });
}
