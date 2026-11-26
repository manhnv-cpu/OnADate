import { describe, expect, it } from 'vitest';
import { isTrustedUrl } from '../../../src/main/security/trusted-sender';

describe('trustedSender', () => {
  it('test_trustedSender_app_origin_pages_are_trusted', () => {
    expect(isTrustedUrl('app://beto/index.html', {})).toBe(true);
    expect(isTrustedUrl('app://beto/', {})).toBe(true);
  });

  it('test_trustedSender_file_urls_are_never_trusted_any_more', () => {
    expect(isTrustedUrl('file:///App/BETO/out/renderer/index.html', {})).toBe(false);
    expect(isTrustedUrl('file:///etc/passwd', {})).toBe(false);
  });

  it('test_trustedSender_other_origins_and_empty_are_rejected', () => {
    for (const url of ['app://evil/index.html', 'app://beto.evil.com/', 'app://beto:8080/', 'app://user@beto/', 'https://example.com/', 'beto-media://local/a.mp4', 'about:blank', 'blob:app://beto/x', 'data:text/html,x', '', undefined, null]) {
      expect(isTrustedUrl(url, {})).toBe(false);
    }
  });

  it('test_trustedSender_dev_server_origin_trusted_only_when_configured', () => {
    expect(isTrustedUrl('http://localhost:5173/', {})).toBe(false);
    expect(isTrustedUrl('http://localhost:5173/', { devServerUrl: 'http://localhost:5173' })).toBe(true);
    expect(isTrustedUrl('http://localhost:9999/', { devServerUrl: 'http://localhost:5173' })).toBe(false);
  });

  it('test_trustedSender_dev_url_with_opaque_origin_scheme_is_never_trusted_L5', () => {
    // file:/data:/blob: URLs have origin "null": configuring one must not make every such page trusted
    for (const dev of ['file:///tmp/index.html', 'data:text/html,x', 'blob:http://localhost:5173/abc', 'about:blank', 'ftp://localhost/']) {
      expect(isTrustedUrl(dev, { devServerUrl: dev })).toBe(false);
      expect(isTrustedUrl('file:///etc/passwd', { devServerUrl: dev })).toBe(false);
      expect(isTrustedUrl('data:text/html,y', { devServerUrl: dev })).toBe(false);
    }
  });

  it('test_trustedSender_https_dev_server_origin_is_accepted_and_garbage_dev_url_trusts_nothing', () => {
    expect(isTrustedUrl('https://dev.local:5173/x', { devServerUrl: 'https://dev.local:5173' })).toBe(true);
    expect(isTrustedUrl('http://localhost:5173/', { devServerUrl: 'not a url' })).toBe(false);
  });
});
