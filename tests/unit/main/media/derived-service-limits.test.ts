// Pins the limits of the derived-job planning that mutation testing found unguarded (re-audit R1-04, re-review R1/Low):
// waveform output cap, pending-map pruning, the half-cap free-space boundary.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pendingJobCount } from '../../../../src/main/media/derived-plan';
import { ensureDerivedAsset } from '../../../../src/main/media/derived-service';
import { KEY, createDerivedHarness, target } from './derived-service-harness';

const d = createDerivedHarness();
beforeEach(() => d.begin());
afterEach(() => d.end());

describe('derivedService limits', () => {
  it('test_derivedService_waveform_pcm_that_reaches_its_cap_fails_and_publishes_no_waveform', async () => {
    // Arrange: every output is 1.3 MB; the 10 s waveform cap is 1.24 MB, the proxy cap 65 MB, the sprite has none
    d.setup(['--mode=ok', '--writeLast=1300000']);
    // Act
    await ensureDerivedAsset(target());
    await d.idle();
    // Assert: a PCM cut short by -fs must not become a short waveform
    const files = d.cache.derivedPaths(KEY, '720p-cfr30-v1');
    const failed = d.failures.filter((f) => f.kind === 'waveform');
    expect(failed).toHaveLength(1);
    expect(failed[0]?.error).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'invalid-data' } });
    expect(existsSync(files.waveform)).toBe(false);
    expect(existsSync(files.proxy)).toBe(true);
    expect(existsSync(files.thumbs)).toBe(true);
  });

  it('test_derivedService_pending_job_refs_are_removed_when_their_job_settles', async () => {
    // Arrange: a proxy job that keeps running
    d.setup(['--mode=hang-silent']);
    await ensureDerivedAsset(target());
    expect(pendingJobCount()).toBe(1);
    // Act
    await d.runner.cancelAll();
    // Assert: audit S-06, the map must not grow by one entry per file ever requested
    expect(pendingJobCount()).toBe(0);
  });

  it.each([
    ['40 percent of the cap is not enough', 26_000_000, false],
    ['60 percent of the cap is enough', 39_000_000, true],
  ])('test_derivedService_free_space_boundary_%s', async (_name, free, accepted) => {
    // Arrange: a 10 s clip has a 65 MB proxy cap and needs half of it free (a real proxy is about a third of the cap)
    d.setup(['--mode=hang-silent'], { freeBytes: () => Promise.resolve(free) });
    // Act
    const run = ensureDerivedAsset(target());
    // Assert
    if (accepted) expect((await run).map((j) => j.kind)).toEqual(['proxy']);
    else await expect(run).rejects.toThrow(/disk/i);
  });

  it('test_derivedService_proxy_job_asks_again_for_room_when_it_starts_and_fails_DISK_FULL', async () => {
    // Arrange: enqueue-time free space is real (plenty); at start time the volume has no room for the proxy
    d.setup(['--mode=ok'], { hasRoomFor: () => Promise.resolve(false) });
    // Act
    await ensureDerivedAsset(target());
    await d.idle();
    // Assert: the proxy job carries needsFreeBytes, so the runner refuses it before spawning ffmpeg
    expect(d.spawned()).toEqual([]);
    expect(d.failures.map((f) => [f.kind, f.error.code])).toEqual([['proxy', 'DISK_FULL']]);
  });

  it('test_derivedService_waveform_job_asks_again_for_room_when_it_starts_and_fails_DISK_FULL', async () => {
    // Arrange: the proxy is cached, so the sprite and the waveform are queued; room is refused for anything that declares a need
    d.setup(['--mode=ok', '--writeLast=64'], { hasRoomFor: () => Promise.resolve(false) });
    const { proxy } = d.cache.derivedPaths(KEY, '720p-cfr30-v1');
    mkdirSync(join(proxy, '..'), { recursive: true });
    writeFileSync(proxy, 'proxy');
    // Act
    await ensureDerivedAsset(target());
    await d.idle();
    // Assert: the waveform (needsFreeBytes) never spawns; the sprite job declares no need and runs
    expect(d.failures.map((f) => [f.kind, f.error.code])).toEqual([['waveform', 'DISK_FULL']]);
    expect(d.spawned().filter((l) => l.endsWith('waveform.pcm.tmp'))).toEqual([]);
    expect(d.spawned().filter((l) => l.endsWith('.part.png'))).toHaveLength(1);
  });
});
