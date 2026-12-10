// dialog:openSubtitle (contract v4): what the user picks becomes a READ grant for that exact `.srt` file, so subtitle:importSrt can pass
// the path guard. Anything else comes back as { path: null } with no grant. Electron's dialog and the IPC router are replaced.
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGrants, resolveAllowed } from '../../../../src/main/security/path-guard';

type Handler = (req: Record<string, never>) => Promise<{ ok: boolean; data?: { path: string | null } }>;
const handlers = new Map<string, Handler>();
const picked = vi.hoisted(() => ({ filePaths: [] as string[], canceled: false, options: undefined as unknown }));
vi.mock('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => null },
  dialog: {
    showOpenDialog: async (options: unknown) => {
      picked.options = options;
      return { canceled: picked.canceled, filePaths: picked.filePaths };
    },
    showSaveDialog: async () => ({ canceled: true }),
  },
}));
vi.mock('../../../../src/main/ipc/ipc-router', () => ({ registerHandler: (c: string, h: Handler) => void handlers.set(c, h) }));
vi.mock('../../../../src/main/logging/logger', () => ({ log: { info: () => undefined, warn: () => undefined, error: () => undefined } }));

let dir = '';
beforeEach(async () => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-open-srt-')));
  picked.canceled = false;
  picked.filePaths = [];
  handlers.clear();
  const { registerDialogIpc } = await import('../../../../src/main/dialog/dialog-ipc');
  registerDialogIpc();
});
afterEach(() => {
  clearGrants();
  rmSync(dir, { recursive: true, force: true });
});
const openSubtitle = async (): Promise<string | null> => {
  const handler = handlers.get('dialog:openSubtitle');
  if (!handler) throw new Error('dialog:openSubtitle is not registered');
  const r = await handler({});
  return r.data?.path ?? null;
};

describe('dialogIpc dialog:openSubtitle', () => {
  it('test_dialogIpc_openSubtitle_grants_read_only_to_srt_file', async () => {
    // Arrange: a real .srt picked in the panel
    const srt = join(dir, 'Lời thoại.SRT');
    writeFileSync(srt, '1\n00:00:01,000 --> 00:00:02,000\nA\n');
    picked.filePaths = [srt];
    // Act
    const path = await openSubtitle();
    // Assert: the canonical path comes back, it is readable, and it is NOT writable (a picked file is never overwritten by an export)
    expect(path).toBe(srt);
    expect(resolveAllowed(srt, 'read')).toBe(srt);
    expect(resolveAllowed(srt, 'write')).toBeNull();
    expect(picked.options).toMatchObject({ properties: ['openFile'], filters: [{ name: 'SRT', extensions: ['srt'] }] });
  });

  it('test_dialogIpc_openSubtitle_other_extension_or_symlink_to_one_gets_null_and_no_grant', async () => {
    // Arrange: a text file, and a link named .srt that leads to it (the panel filter is only a hint)
    const txt = join(dir, 'notes.txt');
    const link = join(dir, 'looks-like.srt');
    writeFileSync(txt, 'secret');
    symlinkSync(txt, link);
    // Act
    picked.filePaths = [txt];
    const plain = await openSubtitle();
    picked.filePaths = [link];
    const linked = await openSubtitle();
    // Assert
    expect([plain, linked]).toEqual([null, null]);
    expect(resolveAllowed(txt, 'read')).toBeNull();
    expect(resolveAllowed(link, 'read')).toBeNull();
  });

  it('test_dialogIpc_openSubtitle_cancel_returns_null', async () => {
    // Arrange
    picked.canceled = true;
    picked.filePaths = [join(dir, 'ignored.srt')];
    // Act + Assert
    expect(await openSubtitle()).toBeNull();
  });
});
