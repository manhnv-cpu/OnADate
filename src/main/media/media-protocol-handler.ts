// beto-media:// request handling, free of Electron so it can be tested with plain Request/Response (media-protocol.ts
// registers it). Requirements and rationale: the header of media-protocol.ts (security audit S-04, P00 spike).
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { fromMediaUrl } from '@shared/media-url';

export interface MediaHandlerDeps {
  /** security/path-guard resolveAllowed: canonical path when the renderer may read it, else null. */
  resolveAllowed(path: string, mode: 'read'): string | null;
  appOrigin: string;
  /** True for files under the app's derived-media folders. Only those are served: never originals, never other files under a granted folder (audit S-04). */
  isDerivedPath(canonicalPath: string): boolean;
  /** Streams (open file descriptors) served at the same time; more get 503. Default 64 (audit S-06). */
  maxOpenStreams?: number;
}

const CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.bin': 'application/octet-stream',
};
/** NONBLOCK: opening a FIFO must not hang the handler; fstat then rejects it. */
const OPEN_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

type Span = { start: number; end: number } | 'unsatisfiable';

/** One `bytes=a-b | a- | -n` range, clamped to the size. Anything else (multi-range, other units, garbage, past the end) is unsatisfiable. */
export function parseRange(header: string, size: number): Span {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '') || size === 0) return 'unsatisfiable';
  if (m[1] === '') {
    const n = Number(m[2]);
    return n === 0 ? 'unsatisfiable' : { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  return start >= size || start > end ? 'unsatisfiable' : { start, end };
}

export function createMediaHandler(deps: MediaHandlerDeps): (request: Request) => Promise<Response> {
  const maxOpen = deps.maxOpenStreams ?? 64;
  let openStreams = 0;
  const base = (extra: Record<string, string> = {}): Headers =>
    new Headers({ 'Access-Control-Allow-Origin': deps.appOrigin, Vary: 'Origin', 'X-Content-Type-Options': 'nosniff', ...extra });
  const plain = (status: number, extra: Record<string, string> = {}): Response => new Response(null, { status, headers: base(extra) });

  return async (request) => {
    // Electron 45's protocol.handle does not forward the Origin header to fetch/<video> (measured), so a missing Origin cannot
    // be refused, and it does not apply CORS to these responses either (audit P04): ACAO is not a barrier. A foreign Origin
    // is refused whenever it is visible; the real control is that only the main window's session resolves beto-media:.
    const origin = request.headers.get('Origin');
    if (origin !== null && origin !== deps.appOrigin) return new Response(null, { status: 403, headers: { 'X-Content-Type-Options': 'nosniff' } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, { Allow: 'GET, HEAD' });

    let requested: string;
    try {
      requested = fromMediaUrl(request.url);
    } catch {
      return plain(404);
    }
    const canonical = deps.resolveAllowed(requested, 'read');
    const type = CONTENT_TYPES[extname(requested).toLowerCase()];
    if (canonical === null || type === undefined || CONTENT_TYPES[extname(canonical).toLowerCase()] === undefined || !deps.isDerivedPath(canonical)) return plain(404);
    if (openStreams >= maxOpen) return plain(503, { 'Retry-After': '1' });
    // Reserve the slot NOW, before the first await: a same-tick burst would otherwise all see the old count (audit R1-01).
    // It is handed to the stream (released on its close) or given back on every exit that returns no stream.
    openStreams += 1;
    let slotHeld = true;
    let streamOwnsSlot = false;
    const release = (): void => {
      if (slotHeld) openStreams -= 1;
      slotHeld = false;
    };
    const handle = await open(canonical, OPEN_FLAGS).catch(() => null);
    if (!handle) return release(), plain(404);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) {
        await handle.close();
        return plain(404);
      }
      const size = stat.size;
      const header = request.headers.get('Range');
      const span: Span = header === null ? { start: 0, end: size - 1 } : parseRange(header, size);
      if (span === 'unsatisfiable' && !(header === null)) {
        await handle.close();
        return plain(416, { 'Content-Range': `bytes */${size}` });
      }
      const range = span === 'unsatisfiable' ? { start: 0, end: -1 } : span; // empty file without Range: 200, no body
      const length = range.end - range.start + 1;
      const headers = base({
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(length),
        'Cache-Control': 'no-cache', // derived files are replaced under the same name when regenerated: revalidate
        ...(header === null ? {} : { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` }),
      });
      const status = header === null ? 200 : 206;
      if (request.method === 'HEAD' || length === 0) {
        await handle.close();
        return new Response(null, { status, headers });
      }
      const stream = handle.createReadStream({ start: range.start, end: range.end, autoClose: true });
      const destroy = (): void => void stream.destroy();
      if (request.signal.aborted) destroy();
      request.signal.addEventListener('abort', destroy, { once: true });
      stream.once('close', () => {
        release();
        request.signal.removeEventListener('abort', destroy);
      });
      const body = Readable.toWeb(stream) as ReadableStream;
      streamOwnsSlot = true; // from here the stream's close releases the slot
      return new Response(body, { status, headers });
    } catch {
      await handle.close().catch(() => undefined);
      return plain(404);
    } finally {
      if (!streamOwnsSlot) release();
    }
  };
}
