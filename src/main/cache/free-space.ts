// Free bytes on the volume that holds a directory, for the "is there room for this derived file?" check (audit S-03).
import { statfs } from 'node:fs/promises';

/** Infinity when the platform cannot say: the check is a cheap guard, not a reason to refuse work. */
export async function freeBytesAt(dir: string): Promise<number> {
  try {
    const s = await statfs(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** A derived job was refused because the cache volume cannot hold its output. */
export class DiskFullError extends Error {
  constructor() {
    super('not enough free disk space for the derived file');
    this.name = 'DiskFullError';
  }
}
