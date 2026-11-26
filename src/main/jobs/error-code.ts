// What may be logged about a caught error: the errno code (EACCES, ENOSPC...), else the error name, never the message or
// stack, which carry paths (cache folders live under the user's home) - P03 re-audit, P04 re-review. `code` is trusted only
// when errno-shaped: a thrown object can carry any string there, including a path (review 261115).
import { errnoShaped } from '../logging/errno-shape';

export function errorCode(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown';
  return errnoShaped((err as NodeJS.ErrnoException).code) ?? (err.name || 'unknown');
}

/**
 * What P08 code logs about a caught error (review L-4): the errno code when there is one, else `EUNKNOWN`. Same shape as `errorCode`'s
 * first branch, but the fallback is errno-shaped too (`errorCode` falls back to the error name, which P04's tests pin).
 */
export function logCode(err: unknown): string {
  return (err instanceof Error ? errnoShaped((err as NodeJS.ErrnoException).code) : undefined) ?? 'EUNKNOWN';
}
