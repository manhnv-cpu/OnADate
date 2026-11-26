// L7b (P04 follow-up): an IPC call from a sender that is not our renderer is refused and logged without the sender's URL path,
// query or credentials (the page is untrusted; a file: URL carries a local path). Only the channel, the scheme and the http(s) host.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const warnings: { msg: string; meta: Record<string, unknown> | undefined }[] = [];
type IpcHandler = (event: unknown, raw: unknown) => Promise<unknown> | unknown;
const handlers = new Map<string, IpcHandler>();
vi.mock('electron', () => ({ ipcMain: { handle: (channel: string, fn: IpcHandler) => void handlers.set(channel, fn) } }));
vi.mock('../../../../src/main/window/create-main-window', () => ({ trustedOrigins: () => ({}) }));
vi.mock('../../../../src/main/window/main-window', () => ({ getMainWindow: () => null }));
vi.mock('../../../../src/main/logging/logger', () => ({ log: { info: vi.fn(), error: vi.fn(), warn: (msg: string, meta?: Record<string, unknown>) => void warnings.push({ msg, meta }) } }));

beforeEach(() => void (warnings.length = 0));

async function callFrom(url: string | undefined): Promise<unknown> {
  const { registerHandler } = await import('../../../../src/main/ipc/ipc-router');
  if (!handlers.has('job:list')) registerHandler('job:list', async () => ({ ok: true, data: { jobs: [] } }));
  const handler = handlers.get('job:list');
  if (!handler) throw new Error('handler not registered');
  return handler({ senderFrame: url === undefined ? null : { url, parent: null }, sender: {} }, {});
}
const logged = (): string => JSON.stringify(warnings);

describe('ipc router logging', () => {
  it('test_ipcRouter_untrusted_https_sender_is_refused_and_logged_with_scheme_and_host_only', async () => {
    // Arrange + Act
    const result = await callFrom('https://user:pw@evil.example.com/secret/page?token=abc#frag');
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.meta).toEqual({ channel: 'job:list', scheme: 'https:', host: 'evil.example.com' });
    expect(logged()).not.toMatch(/secret|token|frag|user|pw@/);
  });

  it('test_ipcRouter_untrusted_file_sender_is_logged_with_the_scheme_only', async () => {
    // Arrange + Act
    await callFrom('file:///Users/someone/Movies/page.html?x=1');
    // Assert
    expect(warnings[0]?.meta).toEqual({ channel: 'job:list', scheme: 'file:' });
    expect(logged()).not.toMatch(/Users|someone|Movies|x=1/);
  });

  it('test_ipcRouter_sender_without_a_frame_url_is_logged_as_invalid', async () => {
    // Arrange + Act
    await callFrom(undefined);
    // Assert
    expect(warnings[0]?.meta).toEqual({ channel: 'job:list', scheme: 'invalid' });
  });
});
