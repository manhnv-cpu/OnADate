// dialog:pickFolder (security audit P06 S-01): the folder the user picks becomes a single-use search root, not a read grant.
// Only `electron` is replaced (the open panel); the handler, the router checks and the real path guard are real.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

type IpcHandler = (event: unknown, raw: unknown) => Promise<unknown>;
const handlers = new Map<string, IpcHandler>();
const panel = { result: { canceled: true, filePaths: [] as string[] } };
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: IpcHandler) => void handlers.set(channel, fn) },
  BrowserWindow: { getFocusedWindow: () => null },
  dialog: { showOpenDialog: async () => panel.result, showSaveDialog: async () => ({ canceled: true }) },
}));
vi.mock('../../../src/main/window/create-main-window', () => ({ trustedOrigins: () => ({}) }));
vi.mock('../../../src/main/window/main-window', () => ({ getMainWindow: () => null }));
vi.mock('../../../src/main/security/ipc-sender', () => ({ isTrustedIpcSender: () => true }));

let root: string;
beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-pick-folder-')));
  const { registerDialogIpc } = await import('../../../src/main/dialog/dialog-ipc');
  registerDialogIpc();
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const pick = (): Promise<unknown> => {
  const h = handlers.get('dialog:pickFolder');
  if (!h) throw new Error('no handler');
  return h({ senderFrame: { url: 'x', parent: null }, sender: {} }, {});
};

describe('dialog:pickFolder', () => {
  it('test_pickFolder_registers_a_single_use_search_root_and_no_read_grant', async () => {
    // Arrange
    const folder = join(root, 'picked');
    mkdirSync(folder);
    writeFileSync(join(folder, 'a.mov'), 'x');
    panel.result = { canceled: false, filePaths: [folder] };
    const { resolveAllowed, takeSearchRoot } = await import('../../../src/main/security/path-guard');
    // Act
    const r = await pick();
    // Assert: the renderer gets the canonical path, nothing under it is readable, the root can be taken exactly once
    expect(r).toEqual({ ok: true, data: { path: folder } });
    expect(resolveAllowed(folder, 'read')).toBeNull();
    expect(resolveAllowed(join(folder, 'a.mov'), 'read')).toBeNull();
    expect(takeSearchRoot(folder)).toBe(folder);
    expect(takeSearchRoot(folder)).toBeNull();
  });

  it('test_pickFolder_cancelled_returns_null_and_registers_nothing', async () => {
    // Arrange
    const folder = join(root, 'not-picked');
    mkdirSync(folder);
    panel.result = { canceled: true, filePaths: [] };
    const { takeSearchRoot } = await import('../../../src/main/security/path-guard');
    // Act
    const r = await pick();
    // Assert
    expect(r).toEqual({ ok: true, data: { path: null } });
    expect(takeSearchRoot(folder)).toBeNull();
  });
});
