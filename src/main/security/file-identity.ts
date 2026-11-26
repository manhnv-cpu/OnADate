// File identity (dev:ino) for security decisions about "is this the same file?" (audit S-02/S-03, review T-020 M2).
// Strings are not identity: on case-insensitive, normalisation-insensitive APFS `CLIP.MP4`, an NFC/NFD spelling and a hard link
// all name one file but compare unequal. The (dev, ino) pair of the file itself does not. No case folding or Unicode
// normalisation is done here or by callers.
// Used by the path guard (read-input check at save time) and meant for export:start and the `.part` rename (P08): refuse
// when the output already exists and isInputIdentity(output, jobInputs) is true.
import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';

/** Opaque identity key `"<dev>:<ino>"` of the file at `path` (symlinks followed), or null when it cannot be determined (missing, dangling, unreadable). null never matches, so a target with no identity is not treated as an input: there is no existing file there to protect. */
export function fileIdentity(path: string): string | null {
  if (typeof path !== 'string' || path.length === 0 || !isAbsolute(path) || path.includes('\u0000')) return null;
  try {
    // bigint: inode numbers on APFS can exceed 2^53; a lossy number could make two files compare equal.
    const st = statSync(path, { bigint: true });
    return `${st.dev}:${st.ino}`;
  } catch {
    return null; // missing, dangling link, loop, permission: no identity
  }
}

/** True only when both paths exist and are the very same file (hard links and symlinks included). A missing side is never "the same". */
export function sameFileIdentity(a: string, b: string): boolean {
  const idA = fileIdentity(a);
  return idA !== null && idA === fileIdentity(b);
}

/** True when `path` exists and is the same file as any of `inputPaths` (inputs that cannot be read are skipped). */
export function isInputIdentity(path: string, inputPaths: Iterable<string>): boolean {
  const id = fileIdentity(path);
  if (id === null) return false;
  for (const input of inputPaths) if (fileIdentity(input) === id) return true;
  return false;
}
