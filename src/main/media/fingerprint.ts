// Asset identity (database/INDEX_STRATEGY.md): size + sha256 of the first and last 1 MiB. Cheap on multi-GB files; a file
// that differs only in the middle collides (accepted, relink also compares duration). The cache key string is defined once
// in shared/project/fingerprint-key.ts and re-exported here.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import type { Fingerprint } from '@shared/project/project-types';

export { fingerprintKey } from '@shared/project/fingerprint-key';

const CHUNK = 1024 * 1024;

/** NONBLOCK: open() of a FIFO must not wait for a writer and pin a libuv thread (audit S-05); fstat then rejects it. NOFOLLOW: no symlink swap after the path check. */
const OPEN_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/** `path` must be a canonical path the path guard allowed. Rejects when it is not a regular file. */
export async function computeFingerprint(path: string, durationUs: number): Promise<Fingerprint> {
  const handle = await open(path, OPEN_FLAGS);
  try {
    const stat = await handle.stat();
    const size = stat.size;
    if (!stat.isFile()) throw new Error('not a regular file');
    const hash = createHash('sha256');
    const read = async (position: number, length: number): Promise<void> => {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, position);
      hash.update(buffer.subarray(0, bytesRead));
    };
    if (size <= 2 * CHUNK) await read(0, size);
    else {
      await read(0, CHUNK);
      await read(size - CHUNK, CHUNK);
    }
    return { sizeBytes: size, headTailSha256: hash.digest('hex'), durationUs };
  } finally {
    await handle.close();
  }
}
