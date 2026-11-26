// beto-media access rules: derived files only (audit S-04, D8), no traversal, no symlink/FIFO, GET/HEAD only, bounded open streams.
import { execFileSync } from 'node:child_process';
import { readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { toMediaUrl } from '@shared/media-url';
import { createMediaHandler } from '../../../src/main/media/media-protocol-handler';
import { ORIGIN, body, bytes, createProtocolHarness } from './protocol-harness';
import type { ProtocolHarness } from './protocol-harness';

let h: ProtocolHarness;
const use = (extra: Parameters<typeof createProtocolHarness>[0] = {}): ProtocolHarness => (h = createProtocolHarness(extra));
afterEach(() => h.cleanup());

describe('mediaProtocol access', () => {
  it('test_mediaProtocol_read_granted_original_outside_derived_dirs_returns_404', async () => {
    // Arrange: audit S-04 / D8, the user granted clip.mp4 (or a whole folder) for import, but only derived files are served
    use();
    h.guard.allowReadDirectory(h.dir);
    writeFileSync(join(h.dir, 'photo.png'), bytes);
    // Act
    const original = await h.get(join(h.dir, 'clip.mp4'));
    const underGrantedFolder = await h.get(join(h.dir, 'photo.png'));
    const derived = await h.get(join(h.cacheDir, 'cached.mp4'));
    // Assert
    expect([original.status, underGrantedFolder.status]).toEqual([404, 404]);
    expect(derived.status).toBe(200);
    expect(derived.headers.get('Cache-Control')).toBe('no-cache');
  });

  it('test_mediaProtocol_path_outside_cache_returns_404', async () => {
    // Arrange: a real file nobody granted, a missing file and a system file
    use();
    writeFileSync(join(h.dir, 'secret.mp4'), bytes);
    // Act + Assert
    expect((await h.get(join(h.dir, 'secret.mp4'))).status).toBe(404);
    expect((await h.get('/etc/passwd')).status).toBe(404);
    expect((await h.get(join(h.cacheDir, 'does-not-exist.mp4'))).status).toBe(404);
  });

  it('test_mediaProtocol_unallowed_path_returns_404', async () => {
    // Arrange: denied and missing give the same answer
    use();
    writeFileSync(join(h.dir, 'other.mp4'), bytes);
    // Act
    const denied = await h.get(join(h.dir, 'other.mp4'));
    const missing = await h.get(join(h.dir, 'missing.mp4'));
    // Assert
    expect([denied.status, missing.status]).toEqual([404, 404]);
    expect(await body(denied)).toEqual(await body(missing));
  });

  it('test_mediaProtocol_dotdot_and_encoded_slash_in_url_return_404', async () => {
    // Arrange + Act
    use();
    const dots = await h.handle(new Request(`beto-media://local${h.cacheDir}/cached.mp4/../../etc/passwd`, { headers: { Origin: ORIGIN } }));
    const encoded = await h.handle(new Request(`beto-media://local/${encodeURIComponent('..')}/${encodeURIComponent('../etc/passwd')}`, { headers: { Origin: ORIGIN } }));
    const query = await h.handle(new Request(`beto-media://local${h.cacheDir}/cached.mp4?x=1`, { headers: { Origin: ORIGIN } }));
    // Assert
    expect(dots.status).toBe(404);
    expect(encoded.status).toBe(404);
    expect(query.status).toBe(404);
  });

  it('test_mediaProtocol_symlink_as_final_component_and_fifo_return_404', async () => {
    // Arrange: a guard that (wrongly) hands back the symlink path itself and calls everything derived; the open must still refuse it
    use();
    symlinkSync(join(h.cacheDir, 'cached.mp4'), join(h.cacheDir, 'link.mp4'));
    execFileSync('mkfifo', [join(h.cacheDir, 'pipe.mp4')]);
    const lax = createMediaHandler({ resolveAllowed: (p) => p, appOrigin: ORIGIN, isDerivedPath: () => true });
    // Act
    const link = await lax(new Request(toMediaUrl(join(h.cacheDir, 'link.mp4')), { headers: { Origin: ORIGIN } }));
    const fifo = await lax(new Request(toMediaUrl(join(h.cacheDir, 'pipe.mp4')), { headers: { Origin: ORIGIN } }));
    // Assert
    expect(link.status).toBe(404);
    expect(fifo.status).toBe(404);
  });

  it('test_mediaProtocol_extension_not_in_allow_list_returns_404', async () => {
    // Arrange
    use();
    writeFileSync(join(h.cacheDir, 'page.html'), '<script>1</script>');
    // Act + Assert
    expect((await h.get(join(h.cacheDir, 'page.html'))).status).toBe(404);
  });

  it.each([['POST'], ['PUT'], ['DELETE']])('test_mediaProtocol_%s_returns_405', async (method) => {
    // Arrange + Act
    use();
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN }, { method });
    // Assert
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET, HEAD');
  });

  it('test_mediaProtocol_head_returns_headers_without_body', async () => {
    // Arrange + Act
    use();
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN }, { method: 'HEAD' });
    // Assert
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Length')).toBe('1000');
    expect((await body(res)).length).toBe(0);
  });

  it('test_mediaProtocol_abort_closes_the_file_descriptor', async () => {
    // Arrange: a large file so the stream cannot finish before the abort
    use();
    const big = join(h.cacheDir, 'big.mp4');
    writeFileSync(big, Buffer.alloc(64 * 1024 * 1024));
    const fdsBefore = readdirSync('/dev/fd').length;
    const controller = new AbortController();
    // Act
    const res = await h.handle(new Request(toMediaUrl(big), { headers: { Origin: ORIGIN }, signal: controller.signal }));
    await res.body?.getReader().read();
    controller.abort(); // the consumer just goes away: only the abort handler can release the file
    // Assert
    await new Promise((r) => setTimeout(r, 200));
    expect(readdirSync('/dev/fd').length).toBeLessThanOrEqual(fdsBefore);
  });

  it('test_mediaProtocol_open_stream_limit_answers_503_and_frees_a_slot_when_a_stream_is_aborted', async () => {
    // Arrange: audit S-06, every concurrent body holds one fd. Two slots, big files so streams stay open
    use({ maxOpenStreams: 2 });
    const big = join(h.cacheDir, 'big.mp4');
    writeFileSync(big, Buffer.alloc(64 * 1024 * 1024));
    const open = async (signal: AbortSignal): Promise<Response> => {
      const res = await h.handle(new Request(toMediaUrl(big), { headers: { Origin: ORIGIN }, signal }));
      await res.body?.getReader().read();
      return res;
    };
    const a = new AbortController();
    const b = new AbortController();
    await open(a.signal);
    await open(b.signal);
    // Act
    const refused = await h.get(big);
    a.abort();
    await new Promise((r) => setTimeout(r, 200));
    const accepted = await h.get(join(h.cacheDir, 'cached.mp4'));
    b.abort();
    // Assert
    expect(refused.status).toBe(503);
    expect(refused.headers.get('Retry-After')).toBe('1');
    expect(accepted.status).toBe(200);
  });

  it('test_mediaProtocol_burst_in_one_tick_never_opens_more_than_the_stream_limit', async () => {
    // Arrange: re-audit R1-01, the cap was checked before the first await and the counter raised after it, so a same-tick burst all saw "0 open"
    use({ maxOpenStreams: 4 });
    const file = join(h.cacheDir, 'cached.mp4');
    // Act: 50 requests issued in the same task, none of the bodies read
    const burst = await Promise.all(Array.from({ length: 50 }, () => h.get(file)));
    const statuses = burst.map((r) => r.status);
    // Assert: 4 streams, the rest refused
    expect(statuses.filter((s) => s === 200)).toHaveLength(4);
    expect(statuses.filter((s) => s === 503)).toHaveLength(46);
    // Act: free the streams
    for (const r of burst) await r.body?.cancel().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 200));
    // Assert: the slots came back
    expect((await h.get(file)).status).toBe(200);
  });

  it.each([
    ['unsatisfiable range', { Origin: ORIGIN, Range: 'bytes=5000-' }, 'GET'],
    ['HEAD', { Origin: ORIGIN }, 'HEAD'],
  ])('test_mediaProtocol_%s_does_not_keep_a_stream_slot', async (_name, headers, method) => {
    // Arrange: a response without a body must give its slot back (with a cap of 1, the second request would be 503 otherwise)
    use({ maxOpenStreams: 1 });
    const file = join(h.cacheDir, 'cached.mp4');
    // Act
    await h.get(file, headers, { method });
    await h.get(join(h.cacheDir, 'missing.mp4'));
    const next = await h.get(file);
    // Assert
    expect(next.status).toBe(200);
    await next.body?.cancel();
  });
});
