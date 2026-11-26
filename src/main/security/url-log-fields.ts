// Logging helper for URLs that come from an untrusted page (blocked window.open / navigation, IPC from a foreign sender).
const MAX_HOST = 253; // the DNS limit; a page controls the host, so the log line must not grow with it

/** What may be logged about a URL an untrusted page asked for: its scheme, plus the host of an http(s) URL. Never the path, query,
 * fragment or credentials (a file: URL carries a local path, a query may carry a token). Text that is not a URL logs as 'invalid'. */
export function urlLogFields(url: string): { scheme: string; host?: string } {
  try {
    const parsed = new URL(url);
    const web = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    return web && parsed.host !== '' ? { scheme: parsed.protocol, host: parsed.host.slice(0, MAX_HOST) } : { scheme: parsed.protocol };
  } catch {
    return { scheme: 'invalid' };
  }
}
