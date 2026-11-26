// L7 (P04 follow-up): what the hardening handlers write to the main log about a blocked window.open / navigation. The URL
// belongs to an untrusted page and may carry a local path, a query token or credentials, so only its scheme (and the host
// of an http(s) URL) is logged, never the path, query or fragment.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Meta = Record<string, unknown> | undefined;
const warnings: { msg: string; meta: Meta }[] = [];
type Listener = (event: { url: string; preventDefault(): void }) => void;
const created: { fire: (contents: unknown) => void } = { fire: () => undefined };
vi.mock('electron', () => ({
  app: { on: (_name: string, fn: (e: unknown, c: unknown) => void) => void (created.fire = (c) => fn({}, c)) },
  session: {},
}));
vi.mock('../../../../src/main/logging/logger', () => ({ log: { info: vi.fn(), error: vi.fn(), warn: (msg: string, meta?: Record<string, unknown>) => void warnings.push({ msg, meta }) } }));

/** Installs the hardening on a stand-in webContents and returns the two handlers it registered. */
async function install(): Promise<{ openHandler: (d: { url: string }) => { action: string }; navigate: Listener }> {
  const { installWebContentsHardening } = await import('../../../../src/main/security/web-contents-hardening');
  installWebContentsHardening({ devServerUrl: undefined });
  let openHandler: (d: { url: string }) => { action: string } = () => ({ action: 'allow' });
  const listeners = new Map<string, Listener>();
  created.fire({ setWindowOpenHandler: (fn: typeof openHandler) => void (openHandler = fn), on: (name: string, fn: Listener) => void listeners.set(name, fn) });
  const navigate = listeners.get('will-navigate');
  if (!navigate) throw new Error('will-navigate handler not registered');
  return { openHandler, navigate };
}
const logged = (): string => JSON.stringify(warnings);

beforeEach(() => void (warnings.length = 0));

describe('web contents hardening logging', () => {
  it('test_hardening_blocked_window_open_logs_scheme_and_host_but_not_path_query_or_credentials', async () => {
    // Arrange
    const { openHandler } = await install();
    // Act
    const verdict = openHandler({ url: 'https://user:pw@evil.example.com:8443/secret/path?token=abc#frag' });
    // Assert
    expect(verdict).toEqual({ action: 'deny' });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.meta).toEqual({ scheme: 'https:', host: 'evil.example.com:8443' });
    expect(logged()).not.toMatch(/secret|token|frag|user|pw@/);
  });

  it('test_hardening_blocked_navigation_to_a_file_url_logs_the_scheme_only', async () => {
    // Arrange
    const { navigate } = await install();
    const preventDefault = vi.fn();
    // Act
    navigate({ url: 'file:///Users/someone/Movies/private%20clip.mp4?x=1', preventDefault });
    // Assert: still blocked, and no local path in the log
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(warnings[0]?.meta).toEqual({ scheme: 'file:' });
    expect(logged()).not.toMatch(/Users|someone|Movies|private|x=1/);
  });

  it('test_hardening_blocked_navigation_to_text_that_is_not_a_url_logs_no_part_of_it', async () => {
    // Arrange
    const { navigate } = await install();
    // Act
    navigate({ url: '/Users/someone/not a url', preventDefault: vi.fn() });
    // Assert
    expect(warnings[0]?.meta).toEqual({ scheme: 'invalid' });
    expect(logged()).not.toMatch(/Users|someone/);
  });

  it('test_hardening_navigation_inside_the_app_origin_is_allowed_and_not_logged', async () => {
    // Arrange
    const { navigate } = await install();
    const preventDefault = vi.fn();
    // Act
    navigate({ url: 'app://beto/index.html', preventDefault });
    // Assert
    expect(preventDefault).not.toHaveBeenCalled();
    expect(warnings).toEqual([]);
  });
});
