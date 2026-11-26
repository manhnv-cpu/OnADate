// Follow-up jobs (sprite, waveform) refused by the runner (queue full / quitting) must not undo or hide what already worked
// (P04 re-review 2, L2): a finished proxy stays finished, and refs of the jobs that did get queued are kept.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureDerivedAsset } from '../../../../src/main/media/derived-service';
import { KEY, createDerivedHarness, probe, target } from './derived-service-harness';

const d = createDerivedHarness();
beforeEach(() => d.begin());
afterEach(() => d.end());

const PROFILE = '720p-cfr30-v1';
const cachedProxy = (): void => {
  const { proxy } = d.cache.derivedPaths(KEY, PROFILE);
  mkdirSync(join(proxy, '..'), { recursive: true });
  writeFileSync(proxy, 'proxy');
};
/** Takes the only derived slot with a job that never ends, so queued jobs wait and a second waiting job exceeds maxQueued 1. */
const holdTheSlot = (): void => void d.runner.enqueue({ kind: 'proxy', bin: 'ffmpeg', durationUs: probe.durationUs, args: ['--mode=hang-silent'] });

describe('derivedService refused follow-ups', () => {
  it('test_derivedService_follow_up_refused_after_the_proxy_finished_keeps_the_proxy_done_and_queues_no_failure', async () => {
    // Arrange: one derived slot and one waiting place: after the proxy the sprite waits there, the waveform is refused
    d.setup(['--mode=ok', '--writeLast=64'], { maxDerivedConcurrent: 1, maxQueued: 1 });
    // Act
    await ensureDerivedAsset(target());
    await d.idle();
    // Assert: the proxy is published and no job:failed (INTERNAL) is sent for it; the sprite that was queued still runs
    const files = d.cache.derivedPaths(KEY, PROFILE);
    expect(d.failures).toEqual([]);
    expect(existsSync(files.proxy)).toBe(true);
    expect(existsSync(files.thumbs)).toBe(true);
    expect(existsSync(files.waveform)).toBe(false);
  });

  it('test_derivedService_some_follow_ups_refused_returns_the_refs_of_the_queued_ones', async () => {
    // Arrange: proxy cached; the slot is held, the sprite takes the one waiting place, the waveform is refused
    d.setup(['--mode=hang-silent'], { maxDerivedConcurrent: 1, maxQueued: 1 });
    cachedProxy();
    holdTheSlot();
    // Act
    const refs = await ensureDerivedAsset(target());
    // Assert: partial refs, no throw
    expect(refs.map((r) => r.kind)).toEqual(['thumbnails']);
  });

  it('test_derivedService_all_follow_ups_refused_throws_the_refusal', async () => {
    // Arrange: proxy cached; no job may wait, so the first follow-up is already refused
    d.setup(['--mode=hang-silent'], { maxQueued: 0 });
    cachedProxy();
    // Act + Assert: nothing queued, so the caller hears it
    await expect(ensureDerivedAsset(target())).rejects.toThrow(/queue is full/);
  });
});
