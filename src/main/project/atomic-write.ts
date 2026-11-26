// Crash-safe file write: temp sibling (`<name>.<rand>.part`, opened O_EXCL|O_NOFOLLOW) -> fsync -> rename -> fsync(dir).
// The temp name is derived here from an already-canonicalised, write-granted path; no caller-supplied temp path exists.
// A failure at any step removes the temp file and leaves the previous file untouched. A rename replaces a symlink at the
// target instead of writing through it. `exclusive` publishes with link(2) so an existing target is never replaced (backups).
import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { link, open, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { log } from '../logging/logger';
import { errnoCode } from './io-errors';

export interface AtomicHandle {
  writeFile(data: string | Uint8Array): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}
export interface AtomicFs {
  open(path: string, flags: number, mode: number): Promise<AtomicHandle>;
  rename(from: string, to: string): Promise<void>;
  link(existing: string, created: string): Promise<void>;
  unlink(path: string): Promise<void>;
  syncDir(dir: string): Promise<void>;
}

export const realAtomicFs: AtomicFs = {
  open: (path, flags, mode) => open(path, flags, mode),
  rename,
  link,
  unlink,
  async syncDir(dir) {
    const handle = await open(dir, constants.O_RDONLY);
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
};

export interface AtomicWriteOptions {
  exclusive?: boolean;
  fs?: AtomicFs;
  /** Temp-name suffix source (tests make it predictable). */
  suffix?: () => string;
}

const OPEN_FLAGS = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
const MAX_NAME_TRIES = 4;

export async function writeFileAtomic(path: string, data: string | Uint8Array, options: AtomicWriteOptions = {}): Promise<void> {
  const fs = options.fs ?? realAtomicFs;
  const suffix = options.suffix ?? ((): string => randomBytes(6).toString('hex'));
  let tmp = '';
  let handle: AtomicHandle | undefined;
  for (let attempt = 0; handle === undefined; attempt++) {
    tmp = `${path}.${suffix()}.part`;
    try {
      handle = await fs.open(tmp, OPEN_FLAGS, 0o644);
    } catch (err) {
      if (errnoCode(err) !== 'EEXIST' || attempt + 1 >= MAX_NAME_TRIES) throw err; // stale or planted name: pick another one
    }
  }
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (options.exclusive) await fs.link(tmp, path);
    else await fs.rename(tmp, path);
  } catch (err) {
    await fs.unlink(tmp).catch(() => undefined);
    throw err;
  }
  // From here the new content is published: a failure below must not be reported as a failed write (L3), only logged.
  if (options.exclusive) await fs.unlink(tmp).catch((err: unknown) => log.warn('temp file not removed after link', { reason: errnoCode(err) }));
  await fs.syncDir(dirname(path)).catch((err: unknown) => log.warn('directory sync failed after publish', { reason: errnoCode(err) })); // else the rename itself can be lost on power failure
}
