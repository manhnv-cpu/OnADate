import { describe, expect, it } from 'vitest';
import { isTrustedIpcSender } from '../../../src/main/security/ipc-sender';

const good = { url: 'app://beto/index.html', isMainFrame: true, isMainWindowContents: true };

describe('ipcSender', () => {
  it('test_ipcSender_main_window_main_frame_with_app_url_is_trusted', () => {
    expect(isTrustedIpcSender(good, {})).toBe(true);
  });

  it('test_ipcSender_subframe_is_rejected_even_with_trusted_url', () => {
    expect(isTrustedIpcSender({ ...good, isMainFrame: false }, {})).toBe(false);
  });

  it('test_ipcSender_other_webContents_is_rejected_even_with_trusted_url', () => {
    expect(isTrustedIpcSender({ ...good, isMainWindowContents: false }, {})).toBe(false);
  });

  it('test_ipcSender_untrusted_or_missing_url_is_rejected', () => {
    expect(isTrustedIpcSender({ ...good, url: 'https://example.com/' }, {})).toBe(false);
    expect(isTrustedIpcSender({ ...good, url: undefined }, {})).toBe(false);
  });
});
