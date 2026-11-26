// beto-media origin rules (media-protocol.ts header, S-04 rule 5 as amended by the P04 audit): a present foreign Origin is
// refused, a missing one is served, ACAO is only ever app://beto. The real barrier is the session binding (e2e).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { ORIGIN, createProtocolHarness } from './protocol-harness';
import type { ProtocolHarness } from './protocol-harness';

let h: ProtocolHarness;
beforeEach(() => void (h = createProtocolHarness()));
afterEach(() => h.cleanup());
const file = (): string => join(h.cacheDir, 'cached.mp4');

describe('mediaProtocol cors', () => {
  it('test_mediaProtocol_foreign_origin_gets_no_acao', async () => {
    // Arrange + Act: an Origin that is present and is not exactly app://beto
    const responses = await Promise.all(['https://evil.example', 'null', 'app://beto.evil.example', 'file://'].map((Origin) => h.get(file(), { Origin })));
    // Assert
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    }
  });

  it('test_mediaProtocol_request_without_origin_header_is_served_with_exact_acao_never_star_or_null', async () => {
    // Arrange: Electron 45 protocol.handle does not pass Origin to the handler (measured: mode=cors, no origin/referer), so "no Origin"
    // cannot be refused. ACAO is not a barrier either (audit P04: Electron does not apply CORS to protocol.handle responses).
    const none = await h.get(file(), {});
    // Act + Assert
    expect(none.status).toBe(200);
    expect(none.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(none.headers.get('Access-Control-Allow-Origin')).not.toMatch(/^(\*|null)$/);
    expect(none.headers.get('Vary')).toBe('Origin');
  });

  it('test_mediaProtocol_app_origin_gets_exact_acao_and_vary', async () => {
    // Arrange + Act
    const res = await h.get(file());
    const missing = await h.get(join(h.cacheDir, 'missing.mp4'));
    // Assert
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(res.headers.get('Vary')).toBe('Origin');
    expect(missing.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });
});
