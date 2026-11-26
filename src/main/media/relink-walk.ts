// Breadth-first, name-ordered walk of a folder the user picked for the relink search. It never leaves that folder:
// symlinks are not followed (and never reported), hidden entries and macOS bundles (.app, .photoslibrary) are not entered, and a
// subfolder on another device (a mount point) is not entered. The walk is bounded by files, folders, depth and time (security
// audit P06 S-03); a subfolder that cannot be read is skipped, only the root failing is an error (the caller maps it).
import { lstat, readdir } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { errorCode } from '../jobs/error-code';
import { log } from '../logging/logger';

export interface WalkedFile {
  path: string;
  sizeBytes: number;
}
export interface WalkLimits {
  maxFiles: number;
  maxDirs: number;
  /** Root = depth 0; folders deeper than this are not entered. */
  maxDepth: number;
  expired(): boolean;
  /** st_dev of a folder (lstat, never follows a link). */
  dirDevice(path: string): Promise<number>;
}
export interface WalkStats {
  /** Why the walk ended early, null when the whole folder was seen. */
  stoppedBy: 'files' | 'dirs' | 'depth' | 'time' | null;
}

const BUNDLE_SUFFIXES = ['.app', '.photoslibrary'];
const isBundle = (name: string): boolean => BUNDLE_SUFFIXES.some((suffix) => name.toLowerCase().endsWith(suffix));

/** True when canonical `p` is below `root` (never the root itself). */
export function isInside(root: string, p: string): boolean {
  const rel = relative(root, p);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

export const lstatDevice = async (path: string): Promise<number> => (await lstat(path)).dev;

/** Yields regular files (hidden ones are not counted). `root` must be a canonical folder main took with takeSearchRoot. */
export async function* walkFiles(root: string, limits: WalkLimits, stats: WalkStats): AsyncGenerator<WalkedFile> {
  const rootDevice = await limits.dirDevice(root); // the root failing is the caller's error
  let level = [root];
  let depth = 0;
  let queued = 1; // folders ever queued (root included): the cap on queued folders is what bounds `next`, not only what is read
  let seen = 0;
  while (level.length > 0) {
    const next: string[] = [];
    for (const dir of level) {
      if (limits.expired()) return void (stats.stoppedBy = 'time');
      let names: string[] = [];
      try {
        const entries = (await readdir(dir, { withFileTypes: true })).filter((e) => !e.name.startsWith('.')).sort((x, y) => (x.name < y.name ? -1 : 1));
        for (const e of entries) {
          if (limits.expired()) return void (stats.stoppedBy = 'time');
          if (e.isFile()) names.push(e.name);
          else if (!e.isDirectory() || isBundle(e.name)) continue;
          else if (depth >= limits.maxDepth) stats.stoppedBy ??= 'depth';
          else if (queued >= limits.maxDirs) stats.stoppedBy ??= 'dirs';
          else if ((await limits.dirDevice(join(dir, e.name)).catch(() => null)) === rootDevice) {
            queued += 1;
            next.push(join(dir, e.name));
          }
        }
      } catch (err) {
        if (dir === root) throw err;
        log.warn('relink: folder skipped', { code: errorCode(err) });
        names = [];
      }
      for (const name of names) {
        if (seen >= limits.maxFiles) return void (stats.stoppedBy = 'files');
        if (limits.expired()) return void (stats.stoppedBy = 'time');
        const path = join(dir, name);
        const info = await lstat(path).catch(() => null);
        if (!info?.isFile()) continue; // vanished, or swapped for a link since readdir
        seen += 1;
        yield { path, sizeBytes: info.size };
      }
    }
    level = next;
    depth += 1;
  }
}
