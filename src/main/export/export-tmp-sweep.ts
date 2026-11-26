// Startup sweep of the export temp folder (audit S-04). A crash or Force Quit mid-export leaves `export-tmp/export-XXXX/` behind (the
// audio file, the segments, rasters). At startup no export can be running (nothing is registered yet), so every entry there is a leftover.
// Only this folder is swept: the app-owned hidden `.part` files next to user outputs are not chased (the user's folders are not ours to scan).
import { lstat, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { logCode } from '../jobs/error-code';

export interface SweepOptions {
  log?: { warn(msg: string, meta?: Record<string, unknown>): void };
  /** Tests only. Default: recursive, forced rm (a symlink entry is unlinked, never followed). */
  remove?: (path: string) => Promise<void>;
}

const removeEntry = (path: string): Promise<void> => rm(path, { recursive: true, force: true });

/** Returns how many entries were removed. A folder that does not exist is not an error; an entry that cannot be removed is logged by code and skipped. */
export async function sweepExportTmp(exportTmp: string, o: SweepOptions = {}): Promise<number> {
  const remove = o.remove ?? removeEntry;
  let names: string[];
  try {
    // A root that is a symlink would make readdir list (and rm delete) the entries of whatever it points at: refuse, never follow.
    if ((await lstat(exportTmp)).isSymbolicLink()) {
      o.log?.warn('export temp folder is a symlink, not swept', { code: 'ELOOP' });
      return 0;
    }
    names = await readdir(exportTmp);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') o.log?.warn('export temp folder not read', { code: logCode(err) });
    return 0;
  }
  let removed = 0;
  for (const name of names) {
    try {
      await remove(join(exportTmp, name));
      removed += 1;
    } catch (err) {
      o.log?.warn('export temp entry not removed', { code: logCode(err) });
    }
  }
  return removed;
}
