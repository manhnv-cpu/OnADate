// derived-store with a fake `api`: only CACHE_MISS means "no derived file"; every other failure is an error state (P01 M8, T-024).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '../../../../src/shared/app-error';
import type { EventName, IpcEvents, JobKind, Result } from '../../../../src/shared/ipc-contract';
import { fingerprintKey } from '../../../../src/shared/project/fingerprint-key';
import { makeAsset } from '../../../support/project-builder';

type Handler = (req: { assetId: string; fingerprintKey: string }) => Result<unknown> | Promise<Result<unknown>>;
interface Fake {
  getDerived: Handler;
  calls: string[];
  listeners: Map<string, (p: unknown) => void>;
}
const fake: Fake = vi.hoisted(() => ({ getDerived: () => ({ ok: true, data: {} }), calls: [], listeners: new Map() }));
vi.mock('../../../../src/renderer/api', () => ({
  api: {
    invoke: async (channel: string, req: { assetId: string; fingerprintKey: string }) => {
      if (channel === 'media:getDerived') fake.calls.push(req.assetId);
      return fake.getDerived(req);
    },
    on: (event: string, cb: (p: unknown) => void) => {
      fake.listeners.set(event, cb);
      return () => void fake.listeners.delete(event);
    },
  },
}));

type Store = typeof import('../../../../src/renderer/state/derived-store');
async function freshStore(): Promise<Store> {
  vi.resetModules();
  return import('../../../../src/renderer/state/derived-store');
}
const emit = <E extends EventName>(event: E, payload: IpcEvents[E]): void => void fake.listeners.get(event)?.(payload);
const jobDone = (assetId: string, kind: JobKind = 'proxy'): IpcEvents['job:done'] => ({ jobId: 'j1', kind, assetId, result: {} });
// crypto.subtle.digest resolves off the main thread, so a bare macrotask is not enough for the call to reach `api`.
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 30));

beforeEach(() => {
  fake.calls.length = 0;
  fake.listeners.clear();
  fake.getDerived = () => fail('CACHE_MISS', 'not ready');
});

describe('derivedStore refreshDerived', () => {
  it('test_derivedStore_refresh_success_stores_media_urls_and_numbers', async () => {
    // Arrange
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => ok({ proxyPath: '/cache/p one.mp4', waveformPath: '/cache/w.bin', samplesPerPeak: 256, thumbIntervalUs: 1_000_000 });
    // Act
    await store.refreshDerived([asset]);
    // Assert
    expect(store.getDerived(asset.id)).toEqual({
      proxyUrl: 'beto-media://local/cache/p%20one.mp4',
      waveformUrl: 'beto-media://local/cache/w.bin',
      samplesPerPeak: 256,
      thumbIntervalUs: 1_000_000,
    });
  });

  it('test_derivedStore_refresh_CACHE_MISS_means_no_derived_file_and_clears_a_previous_value', async () => {
    // Arrange
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => ok({ proxyPath: '/cache/p.mp4' });
    await store.refreshDerived([asset]);
    fake.getDerived = () => fail('CACHE_MISS', 'not ready');
    // Act
    await store.refreshDerived([asset]);
    // Assert: plain "nothing generated", not an error
    expect(store.getDerived(asset.id)).toBeUndefined();
  });

  it('test_derivedStore_refresh_other_error_surfaces_an_error_state_and_keeps_the_previous_urls', async () => {
    // Arrange
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => ok({ proxyPath: '/cache/p.mp4' });
    await store.refreshDerived([asset]);
    fake.getDerived = () => fail('INTERNAL', 'boom');
    // Act
    await store.refreshDerived([asset]);
    // Assert
    expect(store.getDerived(asset.id)).toEqual({ proxyUrl: 'beto-media://local/cache/p.mp4', error: { code: 'INTERNAL', message: 'boom' } });
  });

  it('test_derivedStore_refresh_error_without_previous_value_is_an_error_state_not_empty', async () => {
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => fail('VALIDATION_ERROR', 'bad key');
    await store.refreshDerived([asset]);
    expect(store.getDerived(asset.id)?.error?.code).toBe('VALIDATION_ERROR');
  });

  it('test_derivedStore_refresh_success_after_error_clears_the_error', async () => {
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => fail('INTERNAL', 'boom');
    await store.refreshDerived([asset]);
    fake.getDerived = () => ok({ proxyPath: '/cache/p.mp4' });
    await store.refreshDerived([asset]);
    expect(store.getDerived(asset.id)).toEqual({ proxyUrl: 'beto-media://local/cache/p.mp4' });
  });

  it('test_derivedStore_refresh_relative_path_from_main_becomes_an_error_state_without_rejecting', async () => {
    // Arrange: toMediaUrl throws on a relative path
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => ok({ proxyPath: 'relative/p.mp4' });
    // Act + Assert
    await expect(store.refreshDerived([asset])).resolves.toBeUndefined();
    expect(store.getDerived(asset.id)?.error?.code).toBe('INTERNAL');
    expect(store.getDerived(asset.id)?.proxyUrl).toBeUndefined();
  });

  it('test_derivedStore_refresh_rejected_invoke_becomes_an_error_state_without_rejecting', async () => {
    const store = await freshStore();
    const asset = makeAsset();
    fake.getDerived = () => Promise.reject(new Error('channel closed'));
    await expect(store.refreshDerived([asset])).resolves.toBeUndefined();
    expect(store.getDerived(asset.id)?.error?.code).toBe('INTERNAL');
  });

  it('test_derivedStore_one_failing_asset_does_not_block_the_others', async () => {
    const store = await freshStore();
    const [bad, good] = [makeAsset(), makeAsset()];
    fake.getDerived = (req) => (req.assetId === bad.id ? ok({ proxyPath: 'relative' }) : ok({ proxyPath: '/cache/g.mp4' }));
    await store.refreshDerived([bad, good]);
    expect(store.getDerived(good.id)?.proxyUrl).toBe('beto-media://local/cache/g.mp4');
    expect(store.getDerived(bad.id)?.error).toBeDefined();
  });
});

describe('derivedStore ordering', () => {
  it('test_derivedStore_refresh_answer_arriving_late_from_an_older_request_is_dropped_L6', async () => {
    // Arrange: two requests for one asset (relinked file => other fingerprint); the older answer is held back
    const store = await freshStore();
    const id = makeAsset().id;
    const older = makeAsset({ id, fingerprint: { sizeBytes: 1, headTailSha256: 'a'.repeat(64), durationUs: 1 } });
    const newer = makeAsset({ id, fingerprint: { sizeBytes: 2, headTailSha256: 'b'.repeat(64), durationUs: 1 } });
    const olderKey = await fingerprintKey(older.fingerprint);
    let releaseOlder: () => void = () => undefined;
    const held = new Promise<void>((r) => void (releaseOlder = r));
    fake.getDerived = async (req) => {
      if (req.fingerprintKey !== olderKey) return ok({ proxyPath: '/cache/new.mp4' });
      await held;
      return ok({ proxyPath: '/cache/old.mp4' });
    };
    // Act
    const first = store.refreshDerived([older]);
    await store.refreshDerived([newer]);
    releaseOlder();
    await first;
    // Assert: the newer answer stays
    expect(store.getDerived(id)).toEqual({ proxyUrl: 'beto-media://local/cache/new.mp4' });
  });
});

describe('derivedStore job:done listener', () => {
  it('test_derivedStore_job_done_refreshes_a_known_asset_but_not_exports_or_unknown_assets', async () => {
    // Arrange
    const store = await freshStore();
    const asset = makeAsset();
    await store.refreshDerived([asset]);
    store.startDerivedListener();
    fake.calls.length = 0;
    // Act
    emit('job:done', jobDone(asset.id, 'export'));
    emit('job:done', jobDone('unknown-asset'));
    emit('job:done', jobDone(asset.id));
    await settle();
    // Assert
    expect(fake.calls).toEqual([asset.id]);
  });

  it('test_derivedStore_job_done_with_a_failing_refresh_leaves_no_unhandled_rejection', async () => {
    const store = await freshStore();
    const asset = makeAsset();
    await store.refreshDerived([asset]);
    store.startDerivedListener();
    fake.getDerived = () => Promise.reject(new Error('channel closed'));
    // Act: vitest fails the whole run on an unhandled rejection, so reaching the assertion proves there was none
    emit('job:done', jobDone(asset.id));
    await settle();
    expect(store.getDerived(asset.id)?.error?.code).toBe('INTERNAL');
  });

  it('test_derivedStore_known_assets_are_bounded_oldest_unused_is_forgotten', async () => {
    // Arrange: one more asset than the cache holds
    const store = await freshStore();
    const assets = Array.from({ length: store.KNOWN_ASSETS_LIMIT + 1 }, () => makeAsset());
    await store.refreshDerived(assets);
    store.startDerivedListener();
    fake.calls.length = 0;
    // Act
    emit('job:done', jobDone(assets[0]!.id));
    emit('job:done', jobDone(assets[assets.length - 1]!.id));
    await settle();
    // Assert
    expect(fake.calls).toEqual([assets[assets.length - 1]!.id]);
  });

  it('test_derivedStore_known_assets_job_done_counts_as_use_so_a_busy_asset_survives_eviction', async () => {
    // Arrange: fill the cache, touch the oldest, then add one new asset
    const store = await freshStore();
    const assets = Array.from({ length: store.KNOWN_ASSETS_LIMIT }, () => makeAsset());
    await store.refreshDerived(assets);
    store.startDerivedListener();
    emit('job:done', jobDone(assets[0]!.id));
    await settle();
    await store.refreshDerived([makeAsset()]);
    fake.calls.length = 0;
    // Act
    emit('job:done', jobDone(assets[0]!.id));
    emit('job:done', jobDone(assets[1]!.id));
    await settle();
    // Assert: #1 was the least recently used and is gone, #0 stays
    expect(fake.calls).toEqual([assets[0]!.id]);
  });
});
