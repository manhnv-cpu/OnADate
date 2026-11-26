// The two channels end to end below the renderer: the contract schema, the sender check (trusted here), the handler, the real
// service and the real path guard. Only `electron` is replaced (no window); everything a request touches is real.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ok } from '@shared/app-error';
import type { MediaAsset } from '@shared/project/project-types';

type IpcHandler = (event: unknown, raw: unknown) => Promise<unknown>;
const handlers = new Map<string, IpcHandler>();
vi.mock('electron', () => ({ ipcMain: { handle: (channel: string, fn: IpcHandler) => void handlers.set(channel, fn) } }));
vi.mock('../../../src/main/window/create-main-window', () => ({ trustedOrigins: () => ({}) }));
vi.mock('../../../src/main/window/main-window', () => ({ getMainWindow: () => null }));
vi.mock('../../../src/main/security/ipc-sender', () => ({ isTrustedIpcSender: () => true }));
const cacheDir = '/beto-no-such-cache';
vi.mock('../../../src/main/cache/cache-manager', () => ({
  getCacheManager: () => ({
    isDerivedPath: () => false,
    derivedPaths: () => ({ proxy: `${cacheDir}/proxies/k/p.mp4`, thumbs: `${cacheDir}/thumbs/k/t.png`, waveform: `${cacheDir}/waveforms/k/w.bin` }),
  }),
}));
vi.mock('../../../src/main/media/probe', () => ({ probeFile: async () => ok({ kind: 'video', probe: { durationUs: 5_000_000 } }) }));

let root: string;
let asset: MediaAsset;
/** A folder holding a copy of the asset's bytes (one test, one folder: grants live in the shared guard). */
let folderNo = 0;
function folderWithCopy(): string {
  folderNo += 1;
  const folder = join(root, `folder-${folderNo}`);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'a.mp4'), Buffer.from('relink ipc test bytes'));
  return folder;
}
const call = (channel: string, raw: unknown): Promise<unknown> => {
  const h = handlers.get(channel);
  if (!h) throw new Error(`no handler for ${channel}`);
  return h({ senderFrame: { url: 'x', parent: null }, sender: {} }, raw);
};

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-relink-ipc-')));
  writeFileSync(join(root, 'reference.mp4'), Buffer.from('relink ipc test bytes'));
  const { computeFingerprint } = await import('../../../src/main/media/fingerprint');
  const { makeAsset } = await import('../../support/project-builder');
  asset = makeAsset({ originalPath: join(root, 'gone.mp4'), fingerprint: await computeFingerprint(join(root, 'reference.mp4'), 5_000_000) });
  const { registerRelinkIpc } = await import('../../../src/main/media/relink-ipc');
  registerRelinkIpc();
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('relink ipc', () => {
  it('test_relinkIpc_registers_both_channels', () => {
    // Arrange + Act + Assert
    expect([...handlers.keys()].sort()).toEqual(['media:relinkCheck', 'media:relinkSearch']);
  });

  it('test_relinkSearch_of_a_picked_folder_matches_and_the_match_gets_an_exact_read_grant', async () => {
    // Arrange: the folder was picked (search root, as dialog:pickFolder registers it)
    const { allowSearchRoot, resolveAllowed } = await import('../../../src/main/security/path-guard');
    const folder = folderWithCopy();
    allowSearchRoot(folder);
    // Act
    const found = await call('media:relinkSearch', { folder, assets: [asset] });
    // Assert: the match is a file inside the folder and only that file is readable now
    expect(found).toEqual({ ok: true, data: { matches: [{ assetId: asset.id, path: join(folder, 'a.mp4') }], unresolved: [] } });
    expect(resolveAllowed(join(folder, 'a.mp4'), 'read')).toBe(join(folder, 'a.mp4'));
    expect(resolveAllowed(join(folder, 'other.mp4'), 'read')).toBeNull();
    expect(await call('media:relinkCheck', { asset, candidatePath: join(folder, 'a.mp4') })).toEqual({ ok: true, data: { match: true, candidateFingerprint: asset.fingerprint } });
  });

  it('test_relinkSearch_second_call_with_same_root_is_refused', async () => {
    // Arrange: S-01, a picked folder is a single-use search root
    const { allowSearchRoot } = await import('../../../src/main/security/path-guard');
    const folder = folderWithCopy();
    allowSearchRoot(folder);
    // Act
    const first = await call('media:relinkSearch', { folder, assets: [asset] });
    const second = await call('media:relinkSearch', { folder, assets: [asset] });
    // Assert
    expect(first).toMatchObject({ ok: true });
    expect(second).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', retryable: false } });
  });

  it('test_relinkSearch_folder_that_was_not_picked_is_IO_PERMISSION_DENIED', async () => {
    // Arrange + Act
    const r = await call('media:relinkSearch', { folder: folderWithCopy(), assets: [asset] });
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });

  it('test_relinkCheck_file_under_picked_folder_is_MEDIA_NOT_FOUND', async () => {
    // Arrange: S-01 (oracle), the folder is picked but the file was never picked or matched
    const { allowSearchRoot } = await import('../../../src/main/security/path-guard');
    const folder = folderWithCopy();
    allowSearchRoot(folder);
    // Act
    const r = await call('media:relinkCheck', { asset, candidatePath: join(folder, 'a.mp4') });
    // Assert: no FINGERPRINT_MISMATCH with a hash, just "not found"
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND' } });
    expect(JSON.stringify(r)).not.toContain('headTailSha256');
  });

  it('test_relinkIpc_invalid_payloads_are_VALIDATION_ERROR_not_a_crash', async () => {
    // Arrange + Act
    const relative = await call('media:relinkSearch', { folder: 'relative/dir', assets: [asset] });
    const missingAsset = await call('media:relinkCheck', { candidatePath: join(root, 'reference.mp4') });
    // Assert
    expect(relative).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(missingAsset).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  });
});
