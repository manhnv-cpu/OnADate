// Relink by fingerprint (FR-003, AC-005/AC-006): real files in a temp folder, real hashing; only the ffprobe call and the
// path guard are stand-ins (random bytes are not media; the guard is covered by the integration test).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import type { MediaAsset } from '@shared/project/project-types';
import { computeFingerprint } from '../../../../src/main/media/fingerprint';
import { overlapsCacheDirs } from '../../../../src/main/media/relink-cache-guard';
import { createRelinkService } from '../../../../src/main/media/relink-service';
import type { RelinkDeps } from '../../../../src/main/media/relink-service';
import { walkFiles } from '../../../../src/main/media/relink-walk';
import type { WalkLimits, WalkStats } from '../../../../src/main/media/relink-walk';
import { makeAsset } from '../../../support/project-builder';

const DURATION = 12_000_000;
let root: string;
let granted: string[];
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-relink-')));
  granted = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Seeded pseudo-random bytes (mulberry32): same seed, same file; different seed, different head and tail. */
function randomBytes(size: number, seed: number): Buffer {
  const out = Buffer.alloc(size);
  let a = seed >>> 0;
  for (let i = 0; i < size; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff;
  }
  return out;
}
const put = (relative: string, bytes: Buffer): string => {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
  return target;
};
/** The asset as it was imported: its file at `originalPath` (kept elsewhere or deleted afterwards by the test). */
async function assetFor(name: string, bytes: Buffer): Promise<MediaAsset> {
  const originalPath = put(`library/${name}`, bytes);
  const fingerprint = await computeFingerprint(originalPath, DURATION);
  return makeAsset({ originalPath, fingerprint, probe: { ...makeAsset().probe, durationUs: DURATION } });
}
const deps = (over: Partial<RelinkDeps> = {}): RelinkDeps => ({
  resolveRead: (p) => p,
  takeSearchRoot: (p) => p,
  grantRead: (p) => (granted.push(p), p),
  canonical: (p) => p,
  isDerivedPath: () => false,
  overlapsCache: () => false,
  dirDevice: async () => 1,
  fingerprintOf: computeFingerprint,
  probeDuration: async () => ok(DURATION),
  now: () => 0,
  limits: { maxFiles: 20_000, maxDirs: 50_000, maxDepth: 32, deadlineMs: 120_000 },
  ...over,
});
const limits = (o: Partial<RelinkDeps['limits']>): RelinkDeps['limits'] => ({ maxFiles: 20_000, maxDirs: 50_000, maxDepth: 32, deadlineMs: 120_000, ...o });

describe('relinkSearch', () => {
  it('test_relinkSearch_moved_5_files_all_matched', async () => {
    // Arrange: 5 assets whose files were moved into nested folders of the chosen folder, plus unrelated files
    const assets = await Promise.all([1, 2, 3, 4, 5].map((n) => assetFor(`clip-${n}.mp4`, randomBytes(2_500_000 + n, n))));
    const moved = new Map(assets.map((a, i) => [a.id, put(`moved/deep/${i % 2}/renamed-${i}.mov`, randomBytes(2_500_000 + i + 1, i + 1))]));
    put('moved/notes.txt', randomBytes(100, 99));
    const search = createRelinkService(deps());
    // Act
    const r = await search.searchRelinkFolder(join(root, 'moved'), assets);
    // Assert: every asset maps to its own moved file, nothing unresolved, every match was granted
    expect(r.ok && r.data.unresolved).toEqual([]);
    expect(r.ok && Object.fromEntries(r.data.matches.map((m) => [m.assetId, m.path]))).toEqual(Object.fromEntries(moved));
    expect(granted.sort()).toEqual([...moved.values()].sort());
  });

  it('test_relinkSearch_same_size_different_content_unresolved', async () => {
    // Arrange: the candidate has exactly the asset's size but other bytes
    const asset = await assetFor('a.mp4', randomBytes(3_000_000, 1));
    put('search/same-size.mp4', randomBytes(3_000_000, 2));
    // Act
    const r = await createRelinkService(deps()).searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
    expect(granted).toEqual([]);
  });

  it('test_relinkSearch_same_hash_different_duration_unresolved', async () => {
    // Arrange: identical bytes (hence same head/tail hash) but the probe reports another duration (INDEX_STRATEGY trade-off)
    const bytes = randomBytes(1_000_000, 3);
    const asset = await assetFor('a.mp4', bytes);
    put('search/copy.mp4', bytes);
    const service = createRelinkService(deps({ probeDuration: async () => ok(DURATION + 1) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
  });

  it('test_relinkSearch_skips_hidden_and_app_bundles', async () => {
    // Arrange: the right bytes only exist in places the search must not enter, plus a symlink leading out of the folder
    const bytes = randomBytes(900_000, 4);
    const asset = await assetFor('a.mp4', bytes);
    put('search/.hidden-dir/a.mp4', bytes);
    put('search/.a.mp4', bytes);
    put('search/Editor.app/Contents/a.mp4', bytes);
    put('search/Photos.photoslibrary/originals/a.mp4', bytes);
    symlinkSync(join(root, 'library'), join(root, 'search/link-out'));
    symlinkSync(asset.originalPath, join(root, 'search/linked-file.mp4'));
    // Act
    const r = await createRelinkService(deps()).searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
  });

  it('test_relinkSearch_only_files_of_a_wanted_size_are_hashed', async () => {
    // Arrange: 3 files of other sizes, 1 file of the asset's size
    const bytes = randomBytes(700_000, 5);
    const asset = await assetFor('a.mp4', bytes);
    put('search/small.mp4', randomBytes(699_999, 5));
    put('search/big.mp4', randomBytes(700_001, 5));
    put('search/tiny.mp4', randomBytes(10, 5));
    const wanted = put('search/right.mp4', bytes);
    const fingerprintOf = vi.fn(computeFingerprint);
    // Act
    const r = await createRelinkService(deps({ fingerprintOf })).searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(fingerprintOf.mock.calls.map((c) => c[0])).toEqual([wanted]);
    expect(r.ok && r.data.matches).toEqual([{ assetId: asset.id, path: wanted }]);
  });

  it('test_relinkSearch_stops_at_max_files_and_reports_the_rest_unresolved', async () => {
    // Arrange: cap of 3 files; files are visited in name order, so f1..f3 are seen and f4, f5 never are
    const assets = await Promise.all([1, 2, 3, 4, 5].map((n) => assetFor(`c${n}.mp4`, randomBytes(400_000 + n, n))));
    for (const n of [1, 2, 3, 4, 5]) put(`search/f${n}.mp4`, randomBytes(400_000 + n, n));
    const service = createRelinkService(deps({ limits: limits({ maxFiles: 3 }) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), assets);
    // Assert
    expect(r.ok && r.data.matches.map((m) => m.assetId)).toEqual(assets.slice(0, 3).map((a) => a.id));
    expect(r.ok && r.data.unresolved).toEqual(assets.slice(3).map((a) => a.id));
  });

  it('test_relinkSearch_folder_without_a_grant_is_IO_PERMISSION_DENIED', async () => {
    // Arrange
    const asset = await assetFor('a.mp4', randomBytes(1000, 6));
    const service = createRelinkService(deps({ takeSearchRoot: () => null }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', retryable: false } });
  });

  it('test_relinkSearch_folder_that_is_a_file_is_IO_PERMISSION_DENIED', async () => {
    // Arrange
    const asset = await assetFor('a.mp4', randomBytes(1000, 7));
    // Act
    const r = await createRelinkService(deps()).searchRelinkFolder(asset.originalPath, [asset]);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });
});

describe('relinkCheck', () => {
  it('test_relinkCheck_same_content_returns_match_with_the_probed_fingerprint', async () => {
    // Arrange
    const bytes = randomBytes(2_200_000, 8);
    const asset = await assetFor('a.mp4', bytes);
    const candidate = put('elsewhere/b.mp4', bytes);
    // Act
    const r = await createRelinkService(deps()).checkRelinkCandidate(asset, candidate);
    // Assert
    expect(r).toEqual({ ok: true, data: { match: true, candidateFingerprint: asset.fingerprint } });
  });

  it('test_relinkCheck_different_content_returns_FINGERPRINT_MISMATCH_not_retryable', async () => {
    // Arrange: same size, other bytes
    const asset = await assetFor('a.mp4', randomBytes(1_500_000, 9));
    const candidate = put('elsewhere/b.mp4', randomBytes(1_500_000, 10));
    const other = await computeFingerprint(candidate, DURATION);
    // Act
    const r = await createRelinkService(deps()).checkRelinkCandidate(asset, candidate);
    // Assert: the other file's fingerprint travels in details so the UI can offer "use this file anyway"
    expect(r).toEqual({
      ok: false,
      error: { code: 'FINGERPRINT_MISMATCH', message: expect.any(String), retryable: false, details: { candidateFingerprint: other } },
    });
  });

  it('test_relinkCheck_mismatch_on_a_file_ffprobe_cannot_read_still_returns_FINGERPRINT_MISMATCH', async () => {
    // Arrange
    const asset = await assetFor('a.mp4', randomBytes(5000, 11));
    const candidate = put('elsewhere/notes.mp4', randomBytes(6000, 11));
    const service = createRelinkService(deps({ probeDuration: async () => fail('MEDIA_PROBE_FAILED', 'unreadable') }));
    // Act
    const r = await service.checkRelinkCandidate(asset, candidate);
    // Assert: duration unknown = 0, never invented
    expect(r).toMatchObject({ ok: false, error: { code: 'FINGERPRINT_MISMATCH', details: { candidateFingerprint: { sizeBytes: 6000, durationUs: 0 } } } });
  });

  it('test_relinkCheck_same_bytes_but_other_duration_returns_FINGERPRINT_MISMATCH', async () => {
    // Arrange
    const bytes = randomBytes(5000, 12);
    const asset = await assetFor('a.mp4', bytes);
    const candidate = put('elsewhere/b.mp4', bytes);
    const service = createRelinkService(deps({ probeDuration: async () => ok(DURATION * 2) }));
    // Act
    const r = await service.checkRelinkCandidate(asset, candidate);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FINGERPRINT_MISMATCH', details: { candidateFingerprint: { durationUs: DURATION * 2 } } } });
  });

  it('test_relinkCheck_same_bytes_but_probe_fails_returns_the_probe_error', async () => {
    // Arrange
    const bytes = randomBytes(5000, 13);
    const asset = await assetFor('a.mp4', bytes);
    const candidate = put('elsewhere/b.mp4', bytes);
    const service = createRelinkService(deps({ probeDuration: async () => fail('MEDIA_PROBE_FAILED', 'unreadable', { reason: 'invalid-data' }) }));
    // Act
    const r = await service.checkRelinkCandidate(asset, candidate);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_PROBE_FAILED' } });
  });

  it.each([
    ['not_granted', { resolveRead: () => null }],
    ['a_cache_file', { isDerivedPath: () => true }],
  ] as const)('test_relinkCheck_%s_is_MEDIA_NOT_FOUND', async (_name, over) => {
    // Arrange
    const bytes = randomBytes(5000, 14);
    const asset = await assetFor('a.mp4', bytes);
    const candidate = put('elsewhere/b.mp4', bytes);
    // Act
    const r = await createRelinkService(deps(over)).checkRelinkCandidate(asset, candidate);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', retryable: false } });
  });

  it('test_relinkCheck_missing_file_and_directory_are_MEDIA_NOT_FOUND', async () => {
    // Arrange
    const asset = await assetFor('a.mp4', randomBytes(5000, 15));
    const service = createRelinkService(deps());
    // Act
    const missing = await service.checkRelinkCandidate(asset, join(root, 'nope.mp4'));
    const directory = await service.checkRelinkCandidate(asset, root);
    // Assert
    expect(missing).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND' } });
    expect(directory).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND' } });
  });
});

describe('relinkSearch hardening (security audit P06 S-02, S-03, S-04, review L2)', () => {
  const three = async (): Promise<MediaAsset[]> => {
    const assets = await Promise.all([1, 2, 3].map((n) => assetFor(`c${n}.mp4`, randomBytes(300_000 + n, n))));
    for (const n of [1, 2, 3]) put(`search/f${n}.mp4`, randomBytes(300_000 + n, n));
    return assets;
  };

  it('test_relinkSearch_cache_dir_as_root_is_IO_PERMISSION_DENIED', async () => {
    // Arrange: S-02, the root is (or holds) a derived-media folder
    const asset = await assetFor('a.mp4', randomBytes(2000, 20));
    put('search/a.mp4', randomBytes(2000, 20));
    const service = createRelinkService(deps({ overlapsCache: () => true }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'cache-folder' } } });
    expect(granted).toEqual([]);
  });

  it('test_relinkSearch_skips_files_under_derived_dirs', async () => {
    // Arrange: the right bytes sit only inside a folder the cache owns
    const bytes = randomBytes(5000, 21);
    const asset = await assetFor('a.mp4', bytes);
    put('search/cache/proxies/a.mp4', bytes);
    const service = createRelinkService(deps({ isDerivedPath: (p) => p.includes('/cache/') }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
  });

  it('test_relinkSearch_stops_at_directory_cap', async () => {
    // Arrange: S-03, 6 sibling folders, the wanted file is in the last one, the cap lets 3 folders be read (root + 2)
    const asset = await assetFor('a.mp4', randomBytes(4000, 22));
    for (const n of [1, 2, 3, 4, 5]) put(`search/d${n}/other.bin`, randomBytes(10 + n, 1));
    put('search/d6/a.mp4', randomBytes(4000, 22));
    // Act
    const capped = await createRelinkService(deps({ limits: limits({ maxDirs: 3 }) })).searchRelinkFolder(join(root, 'search'), [asset]);
    const roomy = await createRelinkService(deps({ limits: limits({ maxDirs: 50 }) })).searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(capped).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
    expect(roomy.ok && roomy.data.matches).toHaveLength(1);
  });

  it('test_relinkSearch_stops_at_depth_cap', async () => {
    // Arrange: the file is 3 folders below the root
    const asset = await assetFor('a.mp4', randomBytes(4100, 23));
    put('search/x/y/z/a.mp4', randomBytes(4100, 23));
    // Act
    const shallow = await createRelinkService(deps({ limits: limits({ maxDepth: 2 }) })).searchRelinkFolder(join(root, 'search'), [asset]);
    const deep = await createRelinkService(deps({ limits: limits({ maxDepth: 3 }) })).searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(shallow).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
    expect(deep.ok && deep.data.matches).toHaveLength(1);
  });

  it('test_relinkSearch_does_not_enter_a_subfolder_on_another_device', async () => {
    // Arrange: `mounted` reports another st_dev than the root
    const asset = await assetFor('a.mp4', randomBytes(4200, 24));
    put('search/mounted/a.mp4', randomBytes(4200, 24));
    const service = createRelinkService(deps({ dirDevice: async (p) => (p.endsWith('/mounted') ? 99 : 1) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
  });

  it('test_relinkSearch_concurrent_call_is_JOB_RUNNING_and_the_next_one_after_it_runs', async () => {
    // Arrange: the first search is parked inside its probe
    const bytes = randomBytes(4300, 25);
    const asset = await assetFor('a.mp4', bytes);
    put('search/a.mp4', bytes);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => void (release = resolve));
    const service = createRelinkService(deps({ probeDuration: async () => (await gate, ok(DURATION)) }));
    const taken: string[] = [];
    const counting = createRelinkService(deps({ probeDuration: async () => (await gate, ok(DURATION)), takeSearchRoot: (p) => (taken.push(p), p) }));
    // Act
    const first = counting.searchRelinkFolder(join(root, 'search'), [asset]);
    await vi.waitFor(() => expect(taken).toHaveLength(1));
    const second = await counting.searchRelinkFolder(join(root, 'search'), [asset]);
    release();
    const firstResult = await first;
    const third = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert: the refused call neither took the root nor disturbed the first; the guard is free again afterwards
    expect(second).toMatchObject({ ok: false, error: { code: 'JOB_RUNNING', retryable: true } });
    expect(taken).toHaveLength(1);
    expect(firstResult.ok && firstResult.data.matches).toHaveLength(1);
    expect(third.ok && third.data.matches).toHaveLength(1);
    const afterFailure = await counting.searchRelinkFolder(join(root, 'nope'), [asset]);
    expect(afterFailure).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
    expect((await counting.searchRelinkFolder(join(root, 'search'), [asset])).ok).toBe(true);
  });

  it('test_relinkSearch_past_the_deadline_stops_and_reports_the_rest_unresolved', async () => {
    // Arrange: the clock jumps 1 s while the first match is probed; deadline is 500 ms
    const assets = await three();
    const clock = { t: 0 };
    const service = createRelinkService(deps({ now: () => clock.t, limits: limits({ deadlineMs: 500 }), probeDuration: async () => ((clock.t += 1000), ok(DURATION)) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), assets);
    // Assert: f1 was matched before the clock ran out; f2 and f3 were never looked at
    expect(r.ok && r.data.matches.map((m) => m.assetId)).toEqual([assets[0]?.id]);
    expect(r.ok && r.data.unresolved).toEqual([assets[1]?.id, assets[2]?.id]);
  });

  it('test_relinkSearch_match_resolving_outside_root_is_not_granted', async () => {
    // Arrange: S-04, f2's canonical path (as the guard sees it right before the grant) leads out of the root
    const assets = await three();
    const service = createRelinkService(deps({ canonical: (p) => (p.endsWith('/f2.mp4') ? '/somewhere/else/f2.mp4' : p) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), assets);
    // Assert
    expect(r.ok && r.data.matches.map((m) => m.assetId)).toEqual([assets[0]?.id, assets[2]?.id]);
    expect(r.ok && r.data.unresolved).toEqual([assets[1]?.id]);
    expect(granted.some((g) => g.includes('/somewhere/'))).toBe(false);
  });

  it('test_relinkSearch_one_file_that_vanishes_before_its_grant_leaves_the_other_matches', async () => {
    // Arrange: L2, allowRead throws for f2 (the file went away between lstat and the grant)
    const assets = await three();
    const grantRead = (p: string): string => {
      if (p.endsWith('/f2.mp4')) throw Object.assign(new Error('gone'), { code: 'ENOENT' });
      granted.push(p);
      return p;
    };
    // Act
    const r = await createRelinkService(deps({ grantRead })).searchRelinkFolder(join(root, 'search'), assets);
    // Assert: f1 and f3 are matched, only the asset of f2 is unresolved
    expect(r.ok && r.data.matches.map((m) => m.assetId)).toEqual([assets[0]?.id, assets[2]?.id]);
    expect(r.ok && r.data.unresolved).toEqual([assets[1]?.id]);
  });
});

describe('relink round 2 (re-audit 1: cache guard, hung filesystem, walk bounds)', () => {
  const three = async (): Promise<MediaAsset[]> => {
    const assets = await Promise.all([1, 2, 3].map((n) => assetFor(`c${n}.mp4`, randomBytes(310_000 + n, n))));
    for (const n of [1, 2, 3]) put(`search/f${n}.mp4`, randomBytes(310_000 + n, n));
    return assets;
  };
  const derived = () => ({ proxy: '/c/proxies/k/p.mp4', thumbs: '/c/thumbs/k/t.png', waveform: '/c/waveforms/k/w.bin' });
  const same = (p: string): string => p;

  it.each([
    ['/c/proxies', true],
    ['/c/thumbs/k', true],
    ['/c', false],
    ['/', false],
    ['/home/user', false],
    ['/elsewhere/media', false],
  ])('test_overlapsCacheDirs_root_%s_is_%s', (rootPath, expected) => {
    // Arrange + Act + Assert: a cache folder, or a folder inside one, is refused; a folder that merely holds the cache is not
    expect(overlapsCacheDirs(rootPath, derived, same)).toBe(expected);
  });

  it('test_relinkSearch_root_that_holds_the_cache_skips_cache_files_and_finds_others', async () => {
    // Arrange: the picked root holds the app cache (like picking the home folder); the same bytes are in the cache and elsewhere
    const bytes = randomBytes(6000, 30);
    const asset = await assetFor('a.mp4', bytes);
    put('search/Library/Caches/app/proxies/k/a.mp4', bytes);
    const real = put('search/Movies/a.mp4', bytes);
    const cacheRoot = join(root, 'search/Library/Caches/app');
    const fakeDerived = () => ({ proxy: join(cacheRoot, 'proxies/k/p.mp4'), thumbs: join(cacheRoot, 'thumbs/k/t.png'), waveform: join(cacheRoot, 'waveforms/k/w.bin') });
    const service = createRelinkService(deps({ overlapsCache: (r) => overlapsCacheDirs(r, fakeDerived, same), isDerivedPath: (p) => p.startsWith(`${cacheRoot}/`) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert: the search ran (no cache-folder refusal) and only the file outside the cache matched
    expect(r).toEqual({ ok: true, data: { matches: [{ assetId: asset.id, path: real }], unresolved: [] } });
  });

  it('test_relinkSearch_hung_filesystem_call_ends_at_the_deadline_with_everything_unresolved_and_frees_the_flag', async () => {
    // Arrange (R-1): the st_dev lookup of the root never settles (a stalled network mount)
    const asset = await assetFor('a.mp4', randomBytes(4400, 31));
    put('search/a.mp4', randomBytes(4400, 31));
    const hung = createRelinkService(deps({ dirDevice: () => new Promise<number>(() => undefined), limits: limits({ deadlineMs: 60 }) }));
    // Act
    const started = Date.now();
    const r = await hung.searchRelinkFolder(join(root, 'search'), [asset]);
    const after = await hung.searchRelinkFolder(join(root, 'search'), [asset]);
    // Assert: the search came back by itself, soon after the deadline, with the asset unresolved; the next search is not JOB_RUNNING
    expect(Date.now() - started).toBeLessThan(2000);
    expect(r).toEqual({ ok: true, data: { matches: [], unresolved: [asset.id] } });
    expect(after).not.toMatchObject({ ok: false, error: { code: 'JOB_RUNNING' } });
  });

  it('test_relinkSearch_hung_hash_keeps_the_matches_found_before_it_and_does_not_grant_after_the_deadline', async () => {
    // Arrange: f1 matches, hashing f2 never settles; once released later it must not grant anything
    const assets = await three();
    let release: () => void = () => undefined;
    const blocked = new Promise<void>((resolve) => void (release = resolve));
    const fingerprintOf: RelinkDeps['fingerprintOf'] = async (p, d) => (p.endsWith('/f2.mp4') ? (await blocked, computeFingerprint(p, d)) : computeFingerprint(p, d));
    const service = createRelinkService(deps({ fingerprintOf, limits: limits({ deadlineMs: 60 }) }));
    // Act
    const r = await service.searchRelinkFolder(join(root, 'search'), assets);
    const grantedAtReturn = [...granted];
    release();
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Assert
    expect(r.ok && r.data.matches.map((m) => m.assetId)).toEqual([assets[0]?.id]);
    expect(r.ok && r.data.unresolved).toEqual([assets[1]?.id, assets[2]?.id]);
    expect(granted).toEqual(grantedAtReturn);
  });

  const walkLimits = (o: Partial<WalkLimits>): WalkLimits => ({ maxFiles: 100, maxDirs: 50_000, maxDepth: 32, expired: () => false, dirDevice: async () => 1, ...o });
  const drain = async (folder: string, l: WalkLimits): Promise<{ stats: WalkStats; files: string[] }> => {
    const stats: WalkStats = { stoppedBy: null };
    const files: string[] = [];
    for await (const f of walkFiles(folder, l, stats)) files.push(f.path);
    return { stats, files };
  };

  it('test_relinkWalk_one_huge_folder_does_not_queue_more_subfolders_than_the_folder_cap', async () => {
    // Arrange: 40 subfolders in one folder, cap 5 folders (root + 4)
    for (let n = 0; n < 40; n++) mkdirSync(join(root, 'wide', `d${String(n).padStart(2, '0')}`), { recursive: true });
    let lookups = 0;
    // Act
    const { stats } = await drain(join(root, 'wide'), walkLimits({ maxDirs: 5, dirDevice: async () => (lookups++, 1) }));
    // Assert: the entries loop stopped looking at folders once the cap was reached (1 lookup for the root + 4 queued)
    expect(lookups).toBeLessThanOrEqual(5);
    expect(stats.stoppedBy).toBe('dirs');
  });

  it('test_relinkWalk_entries_loop_stops_when_the_deadline_passes', async () => {
    // Arrange: 40 subfolders, time runs out after 3 folder lookups
    for (let n = 0; n < 40; n++) mkdirSync(join(root, 'wide', `d${String(n).padStart(2, '0')}`), { recursive: true });
    let lookups = 0;
    // Act
    const { stats } = await drain(join(root, 'wide'), walkLimits({ expired: () => lookups > 3, dirDevice: async () => (lookups++, 1) }));
    // Assert
    expect(lookups).toBeLessThanOrEqual(5);
    expect(stats.stoppedBy).toBe('time');
  });

  it('test_relinkWalk_depth_cap_reports_stoppedBy_depth', async () => {
    // Arrange: one folder lies below the cap
    mkdirSync(join(root, 'deep/a/b/c'), { recursive: true });
    // Act
    const { stats } = await drain(join(root, 'deep'), walkLimits({ maxDepth: 2 }));
    // Assert
    expect(stats.stoppedBy).toBe('depth');
  });
});
