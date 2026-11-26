// Cache key of an asset (database/INDEX_STRATEGY.md): sha256 over size + head/tail hash. Same file in two projects => same
// proxy. Defined once here so renderer (media:getDerived request) and main (cache folders, P04) agree on the exact string.
import type { Fingerprint } from './project-types';

export async function fingerprintKey(fp: Pick<Fingerprint, 'sizeBytes' | 'headTailSha256'>): Promise<string> {
  const bytes = new TextEncoder().encode(`${fp.sizeBytes}:${fp.headTailSha256}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
