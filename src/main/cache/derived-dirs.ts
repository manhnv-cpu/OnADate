// "Is this canonical path inside one of the derived-media folders (proxies, thumbs, waveforms)?" Used by the beto-media
// handler (serves only these, audit S-04) and by import/ensureDerived (never treat a cache file as a user's source).
import { realpathSync } from 'node:fs';
import { sep } from 'node:path';

/** `dirs` may be non-canonical (macOS /var -> /private/var): they are resolved on first use, `p` must already be canonical. */
export function createDerivedDirsMatcher(dirs: string[]): (canonicalPath: string) => boolean {
  let resolved: string[] | null = null;
  return (p) => {
    resolved ??= dirs.map((d) => {
      try {
        return realpathSync(d);
      } catch {
        return d;
      }
    });
    return resolved.some((d) => p.startsWith(d + sep));
  };
}
