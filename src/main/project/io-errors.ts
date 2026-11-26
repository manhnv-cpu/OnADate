// Maps a Node filesystem error to the typed IPC error (API_CONTRACT: ENOSPC -> DISK_FULL, EACCES -> IO_PERMISSION_DENIED).
// Only the errno code goes into `details`: never a path or the OS message (they can carry the user's name).
import { fail } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { errnoShaped } from '../logging/errno-shape';

const NO_SPACE = new Set(['ENOSPC', 'EDQUOT']);
const NO_PERMISSION = new Set(['EACCES', 'EPERM', 'EROFS', 'ELOOP', 'ENOENT', 'EISDIR', 'ENOTDIR', 'EEXIST']);

export function errnoCode(err: unknown): string | undefined {
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined;
  return errnoShaped(code); // anything that is not errno-shaped (a path, a message) is dropped
}

export function mapIoError(err: unknown): Result<never> {
  const code = errnoCode(err);
  if (code !== undefined && NO_SPACE.has(code)) return fail('DISK_FULL', 'The disk is full', { reason: code });
  if (code !== undefined && NO_PERMISSION.has(code)) return fail('IO_PERMISSION_DENIED', 'The file cannot be accessed', { reason: code });
  return fail('INTERNAL', 'Unexpected file system error', code === undefined ? undefined : { reason: code });
}
