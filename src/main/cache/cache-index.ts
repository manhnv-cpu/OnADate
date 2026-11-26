// cache-index.json and size helpers of the cache manager. The index is a cache of a cache: unreadable or missing means a rescan.
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export const KEY = /^[0-9a-f]{64}$/;
export interface Entry {
  key: string;
  bytes: number;
  lastUsedAt: number;
}

/** `/a/name.ext` -> `/a/name.part.ext`: what ffmpeg writes before the atomic rename (keeps the extension for muxer detection). */
export const toPartPath = (finalPath: string): string => finalPath.replace(/(\.[^./]+)$/, '.part$1');

/** Bytes of a file, or of everything under a directory. Missing = 0; symlinks are not followed. */
export async function sizeOf(path: string): Promise<number> {
  const st = await lstat(path).catch(() => null);
  if (!st) return 0;
  if (!st.isDirectory()) return st.isFile() ? st.size : 0;
  const names = await readdir(path).catch(() => []);
  return (await Promise.all(names.map((n) => sizeOf(join(path, n))))).reduce((a, b) => a + b, 0);
}

export function loadCacheIndex(indexFile: string): Entry[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(indexFile, 'utf8'));
    const list = (parsed as { entries?: Entry[] }).entries ?? [];
    return list.filter((e) => KEY.test(e.key) && Number.isFinite(e.bytes) && Number.isFinite(e.lastUsedAt)).map((e) => ({ key: e.key, bytes: e.bytes, lastUsedAt: e.lastUsedAt }));
  } catch {
    return [];
  }
}

/** Writes the index; a failure only costs a rescan (LRU order resets), so it is reported through `onError`, never thrown. */
export function saveCacheIndex(cacheDir: string, indexFile: string, entries: Entry[], onError?: (err: unknown) => void): void {
  try {
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(`${indexFile}.part`, JSON.stringify({ version: 1, entries }));
    renameSync(`${indexFile}.part`, indexFile);
  } catch (err) {
    onError?.(err);
  }
}

/** Profile of the newest proxy on disk for the key, for callers that do not know the project fps. */
export function latestProxyProfile(proxiesDir: string, key: string): string | undefined {
  let best: { profile: string; at: number } | undefined;
  try {
    for (const name of readdirSync(join(proxiesDir, key))) {
      const m = /^([a-z0-9][a-z0-9-]*)\.(?:mp4|m4a)$/.exec(name);
      const at = m ? statSync(join(proxiesDir, key, name)).mtimeMs : -1;
      if (m?.[1] && at >= (best?.at ?? 0)) best = { profile: m[1], at };
    }
  } catch {
    return undefined;
  }
  return best?.profile;
}
