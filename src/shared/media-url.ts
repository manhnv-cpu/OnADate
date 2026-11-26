// beto-media://local/<percent-encoded absolute path>  <->  absolute POSIX path.
// Parsed by hand on purpose: the WHATWG URL parser collapses `..` segments silently, which would hide path traversal.
// Rejects `.`/`..`, empty segments (`//`) and decoded segments that contain `/` or `\\` (e.g. `..%2F..%2Fetc`).
export const MEDIA_SCHEME = 'beto-media';
const PREFIX = `${MEDIA_SCHEME}://local`;

export function toMediaUrl(absPath: string): string {
  if (!absPath.startsWith('/')) throw new Error(`toMediaUrl needs an absolute path, got: ${absPath}`);
  return PREFIX + absPath.split('/').map(encodeURIComponent).join('/');
}

export function fromMediaUrl(url: string): string {
  if (!url.startsWith(`${MEDIA_SCHEME}:`)) throw new Error(`not a ${MEDIA_SCHEME} url`);
  if (!url.startsWith(`${PREFIX}/`)) throw new Error(`${MEDIA_SCHEME} url must use host "local" and an absolute path`);
  const encoded = url.slice(PREFIX.length);
  if (/[?#]/.test(encoded)) throw new Error('media url path must not contain a query or fragment');
  const segments = encoded.split('/').map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      throw new Error('media url path has invalid percent-encoding');
    }
  });
  // segments[0] is the empty string before the leading '/'; every other segment must be a plain, non-empty name.
  const [, ...names] = segments;
  const forbidden = (s: string): boolean => s === '' || s === '.' || s === '..' || /[/\\]/.test(s) || s.includes('\u0000');
  if (names.length === 0 || names.some(forbidden)) throw new Error('media url path contains a forbidden segment');
  return segments.join('/');
}
