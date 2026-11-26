// "Is this folder BETO's own derived-media cache, or inside it?" (security audit P06 S-02). The cache manager only answers for
// paths below a derived folder (isDerivedPath); the folders themselves come from the paths it builds for a probe key. A folder
// that merely HOLDS the cache (home, `/`, `~/Library`) is allowed: the search skips cache files one by one (re-audit 1, PM ruling).
import { dirname } from 'node:path';
import { isInside } from './relink-walk';

type DerivedPaths = (key: string, profile: string) => { proxy: string; thumbs: string; waveform: string };

const PROBE_KEY = '0'.repeat(64);

/** True when `root` (canonical) is a derived folder or lies inside one. `canonical` resolves symlinks (macOS /var). */
export function overlapsCacheDirs(root: string, derivedPaths: DerivedPaths, canonical: (p: string) => string | null): boolean {
  const p = derivedPaths(PROBE_KEY, 'relink-probe');
  return [p.proxy, p.thumbs, p.waveform]
    .map((file) => canonical(dirname(dirname(file))))
    .some((dir) => dir !== null && (dir === root || isInside(dir, root)));
}
