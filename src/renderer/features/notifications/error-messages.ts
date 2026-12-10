// One user-facing sentence per ErrorCode, in both languages (P14h, OQ-015). The sentences live in locales/{vi,en}.json under
// `notify.error.<CODE>`; i18n-coverage.test.ts fails when a code of ERROR_CODES has no sentence in either language.
// The sentence never carries a path, a message from main or the raw code: those stay in the log (AppError.message is for developers).
import type { ErrorCode } from '@shared/ipc-contract';
import { t } from '../../i18n/i18n';

export function errorMessageKey(code: ErrorCode): string {
  return `notify.error.${code}`;
}

/** The sentence for `code` in the current language. */
export function errorMessage(code: ErrorCode): string {
  return t(errorMessageKey(code));
}
