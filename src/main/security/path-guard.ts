// Allow-list of filesystem locations the renderer may ask main to touch (SYSTEM_ARCHITECTURE "Bảo mật").
// Grants are split by mode: a file picked as media is READ-only; only a save/export dialog grants WRITE, and only for that
// exact file. App-owned directories (derived caches) are read-only for renderer paths and survive clearGrants().
// This is main-internal API, not the frozen IPC contract.
// Paths are canonicalised component by component (lstat + readlink), so a symlink inside an allowed directory cannot lead
// outside it, whether its target exists or not (a dangling link would let an export create a file elsewhere).
// Callers must operate on the path returned by resolveAllowed(), never on the string they passed in (check/use race).
import { lstatSync, readlinkSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileIdentity } from './file-identity';

const MAX_SYMLINK_HOPS = 40;

/** Absolute path with every symlink resolved; components that do not exist yet are kept as-is. null = unresolvable (fail closed). */
export function canonicalPath(p: string): string | null {
  if (!isUsable(p)) return null;
  let pending = resolve(p).split('/').filter(Boolean);
  let current = '/';
  let hops = 0;
  while (pending.length > 0) {
    const name = pending.shift();
    if (name === undefined) break;
    if (name === '.') continue;
    if (name === '..') {
      current = dirname(current);
      continue;
    }
    const next = join(current, name);
    let isLink: boolean;
    try {
      isLink = lstatSync(next).isSymbolicLink();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      // The rest does not exist yet. A `..` here can only come from a symlink target (the caller's own string was already
      // collapsed by resolve() above), and collapsing `missing/..` lexically would hide a later symlink: fail closed.
      if (pending.includes('..')) return null;
      return resolve(join(next, ...pending));
    }
    if (!isLink) {
      current = next;
      continue;
    }
    hops += 1;
    if (hops > MAX_SYMLINK_HOPS) return null; // loop or absurd chain
    let target: string;
    try {
      target = readlinkSync(next);
    } catch {
      return null;
    }
    if (isAbsolute(target)) current = '/';
    pending = [...target.split('/').filter(Boolean), ...pending];
  }
  return current;
}

function isUsable(p: string): boolean {
  return typeof p === 'string' && p.length > 0 && isAbsolute(p) && !p.includes('\u0000');
}

export type AccessMode = 'read' | 'write';

export function createPathGuard() {
  const readFiles = new Set<string>();
  const readIdentities = new Set<string>(); // dev:ino of each read-granted file, taken at grant time (file may not exist yet)
  const writeFiles = new Set<string>();
  const readDirs = new Set<string>();
  const searchRoots = new Set<string>(); // folders picked for the relink search; walkable once, never readable
  const appReadDirs = new Set<string>(); // never cleared

  const must = (p: string, what: string): string => {
    const target = canonicalPath(p);
    if (target === null) throw new Error(`${what} needs a resolvable absolute path`);
    return target;
  };
  const inside = (dir: string, target: string): boolean => {
    const rel = relative(dir, target);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  };

  return {
    /** Read grant for one file (media picked by the user, a dropped file, a project to open). Returns the canonical path. */
    allowRead(p: string): string {
      const target = must(p, 'allowRead');
      readFiles.add(target);
      const id = fileIdentity(target);
      if (id !== null) readIdentities.add(id);
      return target;
    },
    /** Write grant for one exact file (save/export dialog). Also readable. Returns the canonical path. */
    allowWrite(p: string): string {
      const target = must(p, 'allowWrite');
      writeFiles.add(target);
      return target;
    },
    /**
     * Recursive read grant for a folder. No dialog uses it any more (a picked folder is a search root, see below); it stays for
     * callers that need a directory-wide read grant and for the guard's own tests.
     */
    allowReadDirectory(dir: string): string {
      const target = must(dir, 'allowReadDirectory');
      readDirs.add(target);
      return target;
    },
    /**
     * The folder the user picked for the relink search (security audit P06 S-01). It is NOT a read grant: nothing in it becomes
     * readable, importable or fingerprintable. Main may walk it once (takeSearchRoot) and grants only the exact files that match.
     * Returns the canonical path.
     */
    allowSearchRoot(dir: string): string {
      const target = must(dir, 'allowSearchRoot');
      searchRoots.add(target);
      return target;
    },
    /** Single use: the canonical folder when `p` is exactly a registered search root (the root is consumed), else null. */
    takeSearchRoot(p: string): string | null {
      const target = canonicalPath(p);
      if (target === null || !searchRoots.delete(target)) return null;
      return target;
    },
    /** Read-only app directory (proxies/thumbs/waveforms). Kept by clearGrants(). */
    allowAppDirectory(dir: string): string {
      const target = must(dir, 'allowAppDirectory');
      appReadDirs.add(target);
      return target;
    },
    /** Canonical path when `mode` is allowed, else null. Operate on the returned string, never on the input. */
    resolveAllowed(p: string, mode: AccessMode): string | null {
      const target = canonicalPath(p);
      if (target === null) return null;
      if (writeFiles.has(target)) return target;
      if (mode === 'write') return null;
      if (readFiles.has(target)) return target;
      for (const dir of [...readDirs, ...appReadDirs]) if (inside(dir, target)) return target;
      return null;
    },
    /**
     * True when `p` is an existing file that is a read input: the same file (dev:ino) as a read grant, the file now sitting at
     * a granted path, or a hard link / alias of either. Write-granted files count too once they are read-granted (S-03: export
     * to out.mp4, later import out.mp4 => out.mp4 is an input). A plain write target and a missing file are not inputs.
     * Never compares case-folded or normalised strings. Read-granted directories are not input lists.
     */
    isReadInput(p: string): boolean {
      const target = canonicalPath(p);
      if (target === null) return false;
      const id = fileIdentity(target);
      if (id === null) return false;
      if (readFiles.has(target) || readIdentities.has(id)) return true;
      // A granted file replaced or created after the grant: whatever sits at the granted path is what a job would read.
      for (const granted of readFiles) if (fileIdentity(granted) === id) return true;
      return false;
    },
    /** Drops every user/session grant (call when the project closes). App directories stay. */
    clearGrants(): void {
      readFiles.clear();
      readIdentities.clear();
      writeFiles.clear();
      readDirs.clear();
      searchRoots.clear();
    },
  };
}

const guard = createPathGuard();
export const allowRead = guard.allowRead;
export const allowWrite = guard.allowWrite;
export const allowReadDirectory = guard.allowReadDirectory;
export const allowSearchRoot = guard.allowSearchRoot;
export const takeSearchRoot = guard.takeSearchRoot;
export const allowAppDirectory = guard.allowAppDirectory;
export const resolveAllowed = guard.resolveAllowed;
export const clearGrants = guard.clearGrants;
export const isReadInput = guard.isReadInput;
