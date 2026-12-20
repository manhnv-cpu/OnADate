// Review T-111 p04 M-3: a picture gets no proxy, sprite or waveform. derived-plan.ts has two guards for it (missing() and
// ensureDerivedAsset()); each test below pins ONE of them, so removing either guard alone turns a test red.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import type { MediaProbe } from '@shared/project/project-types';
import { ensureDerivedAsset, missing, rememberedProfile } from '../../../../src/main/media/derived-plan';
import { KEY, createDerivedHarness, target } from './derived-service-harness';

const d = createDerivedHarness();
beforeEach(() => d.begin());
afterEach(() => d.end());

const pictureProbe: MediaProbe = { durationUs: IMAGE_SOURCE_DURATION_US, width: 4000, height: 3000, isVfr: false, rotation: 0, videoCodec: 'mjpeg', hasAudio: false };

describe('derivedPlan image', () => {
  it('test_derivedPlan_missing_for_image_with_empty_cache_needs_nothing', () => {
    // Arrange: a real, empty cache; a video with the same key would need a proxy
    d.setup(['--mode=ok']);
    // Act
    const need = missing({ key: KEY, kind: 'image', probe: pictureProbe, fps: 30 });
    // Assert
    expect(need).toEqual({ proxy: false, thumbnails: false, waveform: false });
    expect(missing({ key: KEY, kind: 'video', probe: pictureProbe, fps: 30 }).proxy).toBe(true); // control: the cache is empty
  });

  it('test_derivedPlan_ensureDerivedAsset_image_queues_nothing_and_remembers_no_profile', async () => {
    // Arrange
    d.setup(['--mode=ok']);
    // Act
    const jobs = await ensureDerivedAsset(target({ assetId: 'picture-1', path: '/media/in.jpg', kind: 'image', probe: pictureProbe }));
    // Assert: returns before any planning, so no job, no process and no proxy profile for media:getDerived
    expect(jobs).toEqual([]);
    expect(d.runner.list()).toEqual([]);
    expect(d.spawned()).toEqual([]);
    expect(rememberedProfile('picture-1')).toBeUndefined();
  });
});
