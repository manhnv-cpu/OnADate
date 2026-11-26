// The last step of an export and the names it works with: the app-owned `.part` name (audit S-01) and the publish of the finished
// part at the output path (audit S-03). Moved out of export-service.ts to keep that file under 200 lines.
import { randomBytes } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { link, lstat, rename, rm, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { log } from '../logging/logger';
import { logCode } from '../jobs/error-code';
import { isInputIdentity } from '../security/file-identity';

type Empty = Record<string, never>;

export const exists = async (p: string): Promise<boolean> => lstat(p).then(() => true, () => false);
const realOf = (p: string): string | null => {
  try {
    return realpathSync.native(p);
  } catch {
    return null;
  }
};

/** S-03: the output is the same file as an input (dev:ino, hard links included) or resolves to the same real path. */
export function isInput(output: string, inputs: string[]): boolean {
  if (isInputIdentity(output, inputs)) return true;
  const target = realOf(output);
  return target !== null && inputs.some((i) => realOf(i) === target);
}

const randomSuffix = (): string => randomBytes(6).toString('hex');
const MAX_NAME_ATTEMPTS = 16;
const MAX_BASE_CHARS = 120; // the part name adds ~25 characters to a file name that may already be long

/**
 * S-01: the `.part` is a file THIS export creates, so it gets a name nobody else uses: `.<name>.beto-<12 hex>.part.mp4` next to the output
 * (same volume, so link/rename work). A name that already exists is never reused and never deleted, whatever it is (a source clip called
 * `<name>.part.mp4` included): a new suffix is drawn until lstat finds nothing. `null` after too many collisions.
 */
export async function uniquePartPath(output: string, suffix: () => string = randomSuffix, taken: (p: string) => Promise<boolean> = exists): Promise<string | null> {
  const base = basename(output).replace(/\.mp4$/i, '').slice(0, MAX_BASE_CHARS);
  for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
    const candidate = join(dirname(output), `.${base}.beto-${suffix()}.part.mp4`);
    if (!(await taken(candidate))) return candidate;
  }
  return null;
}

/** The two file system calls a volume can refuse; injected by tests only. */
export interface PublishOps {
  link(existing: string, created: string): Promise<void>;
  unlink(path: string): Promise<void>;
}
const REAL_OPS: PublishOps = { link, unlink };

const PUBLISH_FALLBACK = new Set(['EPERM', 'ENOTSUP', 'EXDEV', 'ENOSYS', 'EOPNOTSUPP']); // volumes without hard links (FAT, exFAT, some network shares)

/**
 * Puts the finished `.part` at `outputPath`. The identity check runs again here (S-03: the target may have become an alias of an
 * input while ffmpeg ran). overwrite=false: link(2) never replaces a file, so EEXIST is the answer and there is no check-then-write
 * window (PM ruling C, Q4); overwrite=true: rename after the check. Any refusal removes the `.part` and leaves the target untouched.
 */
export async function finalizeExportOutput(partPath: string, outputPath: string, inputPaths: string[], overwrite: boolean, ops: PublishOps = REAL_OPS): Promise<Result<Empty>> {
  const refused = async (reason: 'is-input' | 'exists', message: string): Promise<Result<never>> => {
    await rm(partPath, { force: true });
    return fail('EXPORT_OUTPUT_EXISTS', message, { reason });
  };
  try {
    if (isInput(outputPath, inputPaths)) return await refused('is-input', 'The output file is also an input of this project: export to another name');
    if (overwrite) await rename(partPath, outputPath);
    else {
      try {
        await ops.link(partPath, outputPath);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code ?? '';
        if (code === 'EEXIST') return await refused('exists', 'A file with that name already exists');
        if (!PUBLISH_FALLBACK.has(code)) throw err;
        if (await exists(outputPath)) return await refused('exists', 'A file with that name already exists');
        await rename(partPath, outputPath); // no hard links here: the check-then-write window cannot be closed
        return ok({});
      }
      // The output exists now, so the export is done even when the extra name cannot be removed (L-5). The runner's cleanup tries the part again.
      await ops.unlink(partPath).catch((err: unknown) => log.warn('export part file not removed after publish', { code: logCode(err) }));
    }
    return ok({});
  } catch (err) {
    log.error('export could not be published', { code: logCode(err) });
    await rm(partPath, { force: true }).catch((e: unknown) => log.warn('export part file not removed', { code: logCode(e) })); // the part is this export's own file (S-01): nothing is published, nothing is left
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOSPC') return fail('DISK_FULL', 'The disk is full');
    if (code === 'EACCES' || code === 'EPERM') return fail('IO_PERMISSION_DENIED', 'The export could not be saved at that location');
    return fail('INTERNAL', 'The export could not be saved');
  }
}
