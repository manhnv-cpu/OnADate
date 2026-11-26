// beto-media ranges and full responses (media-protocol.ts header, audit S-04: single range 206/416, nosniff). Files come from the derived-cache folder.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { ORIGIN, body, bytes, createProtocolHarness } from './protocol-harness';
import type { ProtocolHarness } from './protocol-harness';

let h: ProtocolHarness;
beforeEach(() => void (h = createProtocolHarness()));
afterEach(() => h.cleanup());

describe('mediaProtocol ranges', () => {
  it('test_mediaProtocol_range_request_returns_206', async () => {
    // Arrange + Act
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN, Range: 'bytes=10-19' });
    // Assert
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 10-19/1000');
    expect(res.headers.get('Content-Length')).toBe('10');
    expect(res.headers.get('Accept-Ranges')).toBe('bytes');
    expect(await body(res)).toEqual(bytes.subarray(10, 20));
  });

  it.each([
    ['open-ended', 'bytes=990-', 'bytes 990-999/1000', 990, 1000],
    ['suffix', 'bytes=-5', 'bytes 995-999/1000', 995, 1000],
    ['end clamped to the file size', 'bytes=900-5000', 'bytes 900-999/1000', 900, 1000],
    ['suffix larger than the file', 'bytes=-5000', 'bytes 0-999/1000', 0, 1000],
  ])('test_mediaProtocol_%s_range_is_served_as_206', async (_n, range, contentRange, from, to) => {
    // Arrange + Act
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN, Range: range });
    // Assert
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe(contentRange);
    expect(await body(res)).toEqual(bytes.subarray(from, to));
  });

  it.each([
    ['start beyond the size', 'bytes=1000-'],
    ['start far beyond the size', 'bytes=5000-6000'],
    ['multiple ranges', 'bytes=0-1,5-6'],
    ['reversed range', 'bytes=20-10'],
    ['zero-length suffix', 'bytes=-0'],
    ['garbage', 'bytes=abc'],
    ['other unit', 'items=0-5'],
  ])('test_mediaProtocol_range_%s_returns_416', async (_n, range) => {
    // Arrange + Act
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN, Range: range });
    // Assert
    expect(res.status).toBe(416);
    expect(res.headers.get('Content-Range')).toBe('bytes */1000');
  });

  it('test_mediaProtocol_no_range_returns_200_full_file_with_type_and_nosniff', async () => {
    // Arrange + Act
    const res = await h.get(join(h.cacheDir, 'cached.mp4'));
    // Assert
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('video/mp4');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Length')).toBe('1000');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');
    expect(await body(res)).toEqual(bytes);
  });

  it('test_mediaProtocol_head_returns_headers_without_body', async () => {
    // Arrange + Act
    const res = await h.get(join(h.cacheDir, 'cached.mp4'), { Origin: ORIGIN }, { method: 'HEAD' });
    // Assert
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Length')).toBe('1000');
    expect((await body(res)).length).toBe(0);
  });
});

