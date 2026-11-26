// The glue between the video pool and the rest of the engine (R-2 of the re-review): when the pool takes an element away from
// a clip, the element's GPU texture and sound must go with it, or the next clip shows the old picture (H1).
import { describe, expect, it } from 'vitest';
import { wantedClips } from '../../../../src/renderer/preview-engine/frame-plan';
import { buildPoolDeps } from '../../../../src/renderer/preview-engine/pool-deps';
import { createVideoPool } from '../../../../src/renderer/preview-engine/video-pool';
import { FakeEl, build } from './frame-plan-fixtures';

function setup() {
  const log: string[] = [];
  const created: FakeEl[] = [];
  const deps = buildPoolDeps<FakeEl>({
    create: () => {
      const el = new FakeEl();
      created.push(el);
      return el;
    },
    audio: { attach: () => log.push('attach'), detach: () => log.push('detach'), setGain: (_el, g) => log.push(`gain:${g}`) },
    gl: { releaseTexture: () => log.push('releaseTexture') },
    remove: () => log.push('remove'),
  });
  return { pool: createVideoPool<FakeEl>(deps), log, created };
}

describe('poolDeps', () => {
  it('test_poolDeps_element_leaving_its_clip_loses_its_texture_and_its_sound', () => {
    // Arrange: clip A 0-4 s and clip C 20-24 s on one track; A is on screen
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000], [0, 20_000_000, 0, 4_000_000]]);
    const { pool, log, created } = setup();
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements: 2 });
    log.length = 0;
    // Act: the playhead jumps to the gap, so A's element goes back to the free list
    pool.sync(wantedClips(idx, derived, 12_000_000), { tUs: 12_000_000, playing: false, fps: 30, maxElements: 2 });
    // Assert: silenced and its texture released, once
    expect(log).toEqual(['gain:0', 'releaseTexture']);
    expect(created).toHaveLength(1);
  });

  it('test_poolDeps_new_element_is_routed_into_audio_and_destroyed_with_the_pool', () => {
    // Arrange
    const { idx, derived } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const { pool, log } = setup();
    // Act
    pool.sync(wantedClips(idx, derived, 1_000_000), { tUs: 1_000_000, playing: false, fps: 30, maxElements: 2 });
    pool.dispose();
    // Assert: routed in on creation; on dispose the live element is released (silenced, texture freed), then detached and removed
    expect(log).toEqual(['attach', 'gain:0', 'releaseTexture', 'detach', 'remove']);
  });
});
