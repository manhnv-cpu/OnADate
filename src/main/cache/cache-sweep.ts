// Files a crash or a quit can leave inside the cache: ffmpeg `.part` outputs, the peaks `.part` and the waveform PCM temp
// file. Counted by the cache scan but never reused, so they are deleted at startup (before any job runs).
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { KEY, sizeOf } from './cache-index';

const STALE = /\.part(\.[a-z0-9]+)?$|^waveform\.pcm\.tmp$/;

/** Deletes stale files under `<root>/<fingerprintKey>/` for each root, except for keys a job holds right now (`isBusy`); returns the bytes freed. */
export async function sweepStaleFiles(roots: string[], isBusy: (key: string) => boolean = () => false): Promise<number> {
  let freed = 0;
  for (const root of roots) {
    for (const key of await readdir(root).catch(() => [])) {
      if (!KEY.test(key) || isBusy(key)) continue;
      for (const name of await readdir(join(root, key)).catch(() => [])) {
        if (!STALE.test(name) || isBusy(key)) continue; // checked again per file: a job may acquire the key while the sweep awaits
        const size = await sizeOf(join(root, key, name));
        if (isBusy(key)) continue; // and once more right before the delete: the size await is a gap in which a job may take the key
        await rm(join(root, key, name), { force: true });
        freed += size;
      }
    }
  }
  return freed;
}
