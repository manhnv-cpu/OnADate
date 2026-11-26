// Error codes of docs/API_CONTRACT.md "Error codes" (test_ipcContract_error_codes_match_api_contract_doc keeps them equal).
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'PROJECT_PARSE_ERROR',
  'PROJECT_SCHEMA_INVALID',
  'PROJECT_SCHEMA_UNSUPPORTED',
  'PROJECT_MIGRATION_FAILED',
  'MEDIA_NOT_FOUND',
  'MEDIA_PROBE_FAILED',
  'MEDIA_UNSUPPORTED',
  'FINGERPRINT_MISMATCH',
  'CACHE_MISS',
  'SRT_PARSE_ERROR',
  'SRT_ENCODING_UNSUPPORTED',
  'FFMPEG_NOT_FOUND',
  'FFMPEG_EXIT_NONZERO',
  'FFMPEG_CRASHED',
  'JOB_CANCELLED',
  'JOB_NOT_FOUND',
  'JOB_STALLED',
  'JOB_RUNNING',
  'EXPORT_OUTPUT_EXISTS',
  'DISK_FULL',
  'IO_PERMISSION_DENIED',
  'UPDATE_NETWORK_ERROR',
  'UPDATE_NOT_DOWNLOADED',
  'UPDATE_SIGNATURE_INVALID',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface AppError {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  retryable: boolean;
}

/** `retryable` column of the doc table. */
export const RETRYABLE_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'CACHE_MISS',
  'FFMPEG_EXIT_NONZERO',
  'FFMPEG_CRASHED',
  'JOB_STALLED',
  'JOB_RUNNING',
  'DISK_FULL',
  'UPDATE_NETWORK_ERROR',
]);
