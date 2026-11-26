import { RETRYABLE_CODES } from './ipc-error-codes';
import type { AppError, ErrorCode } from './ipc-error-codes';
import type { Result } from './ipc-contract';

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(code: ErrorCode, message: string, details?: Record<string, unknown>): Result<never> {
  const error: AppError = { code, message, retryable: isRetryable(code) };
  if (details !== undefined) error.details = details;
  return { ok: false, error };
}

export function isRetryable(code: ErrorCode): boolean {
  return RETRYABLE_CODES.has(code);
}
