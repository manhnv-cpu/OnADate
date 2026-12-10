// The messages of the subtitle import/export (owner addition A, 2026-11-27): which locale key and parameters describe a typed error
// (`code` + `details.reason`) or a half-successful import. Pure: the UI renders `t(key, params)`; nothing from the error's message
// or details is ever placed in a parameter (a message can carry a path), only fixed keys, counts and line numbers.
import type { AppError } from '@shared/ipc-contract';
import { MAX_SRT_WARNINGS } from '@shared/srt/srt';

/** What `subtitle:exportSrt` accepts (ipc-schemas.ts maxItems). */
export const MAX_EXPORT_CUES = 20000;

export interface SkippedLine {
  line: number;
  reasonKey: string;
}
export interface SubtitleNotice {
  kind: 'info' | 'warning' | 'error';
  key: string;
  params?: Record<string, string | number>;
  /** Cues skipped by an import: the file line of the bad block and why (the parser lists at most MAX_SRT_WARNINGS). */
  lines?: SkippedLine[];
  /** A header shown above `lines` when `key` itself does not introduce them (SRT_PARSE_ERROR). */
  listKey?: string;
  /** The subtitle track and project the notice belongs to (UI review H1): shown only there, cleared when the user moves on. */
  scope?: { projectId: string; trackId: string };
  /** `edit`: a refused edit, cleared by the next successful one. `io`: an import/export result. */
  source?: 'io' | 'edit';
}
export type SubtitleOperation = 'import' | 'export';

const WARNING_REASONS = new Set(['bad-timestamp', 'end-not-after-start', 'empty-text']);
/** `details.reason` values of VALIDATION_ERROR that have a message of their own. */
const REASONS = new Set(['srt-too-large', 'srt-too-many-cues']);
const CODES = new Set(['SRT_PARSE_ERROR', 'SRT_ENCODING_UNSUPPORTED', 'DISK_FULL']);

const reasonKey = (reason: string): string => (WARNING_REASONS.has(reason) ? `subtitles.warning.${reason}` : 'subtitles.warning.unknown');

/** The well-formed `{ line, reason }` items of an untrusted list (a positive integer line, a string reason), at most the parser's cap. */
function skippedLines(list: unknown): SkippedLine[] {
  if (!Array.isArray(list)) return [];
  const out: SkippedLine[] = [];
  for (const item of list as unknown[]) {
    if (out.length === MAX_SRT_WARNINGS) break;
    if (typeof item !== 'object' || item === null) continue;
    const { line, reason } = item as { line?: unknown; reason?: unknown };
    if (typeof line === 'number' && Number.isSafeInteger(line) && line > 0 && typeof reason === 'string') out.push({ line, reasonKey: reasonKey(reason) });
  }
  return out;
}

/** The message of a refused or failed subtitle request (`op` tells a file that could not be read from one that could not be written). */
export function failureNotice(e: Pick<AppError, 'code' | 'details'>, op: SubtitleOperation): SubtitleNotice {
  const reason = e.details?.['reason'];
  if (typeof reason === 'string' && REASONS.has(reason) && e.code === 'VALIDATION_ERROR') return { kind: 'error', key: `subtitles.error.${reason}` };
  if (e.code === 'IO_PERMISSION_DENIED') return { kind: 'error', key: `subtitles.error.IO_PERMISSION_DENIED.${op}` };
  if (e.code === 'SRT_PARSE_ERROR') {
    const lines = skippedLines(e.details?.['warnings']); // owner decision D8: main sends the skipped lines of an all-bad file here
    if (lines.length === 0) return { kind: 'error', key: 'subtitles.error.SRT_PARSE_ERROR' };
    const listKey = lines.length >= MAX_SRT_WARNINGS ? 'subtitles.error.SRT_PARSE_ERROR.linesAtLeast' : 'subtitles.error.SRT_PARSE_ERROR.lines';
    return { kind: 'error', key: 'subtitles.error.SRT_PARSE_ERROR', listKey, params: { skipped: lines.length, max: MAX_SRT_WARNINGS }, lines };
  }
  if (CODES.has(e.code)) return { kind: 'error', key: `subtitles.error.${e.code}` };
  return { kind: 'error', key: 'subtitles.error.generic' };
}

/**
 * The result of an import. The parser lists at most MAX_SRT_WARNINGS bad blocks and the IPC result carries no total, so a full list
 * reads "at least {max}" (owner decision D6): true whether the file had exactly 200 bad blocks or more.
 */
export function importDoneNotice(count: number, warnings: readonly { line: number; reason: string }[]): SubtitleNotice {
  if (warnings.length === 0) return { kind: 'info', key: 'subtitles.import.done', params: { count } };
  const lines = warnings.map((w) => ({ line: w.line, reasonKey: reasonKey(w.reason) }));
  if (warnings.length >= MAX_SRT_WARNINGS) return { kind: 'warning', key: 'subtitles.import.doneWithSkippedAtLeast', params: { count, max: MAX_SRT_WARNINGS }, lines };
  return { kind: 'warning', key: 'subtitles.import.doneWithSkipped', params: { count, skipped: warnings.length }, lines };
}

export const exportDoneNotice = (count: number): SubtitleNotice => ({ kind: 'info', key: 'subtitles.export.done', params: { count } });
export const exportTooManyNotice = (count: number): SubtitleNotice => ({ kind: 'error', key: 'subtitles.export.tooMany', params: { max: MAX_EXPORT_CUES, count } });

/** A result the project constraints refused (VALIDATION_ERROR with `details.violations[0].code`): the causes we can name are a cue that ends at or before its start and a timeline past 60 minutes. */
export function rejectedNotice(e: Pick<AppError, 'details'>): SubtitleNotice {
  const list = e.details?.['violations'];
  const first: unknown = Array.isArray(list) ? list[0] : undefined;
  const code = typeof first === 'object' && first !== null ? (first as { code?: unknown }).code : undefined;
  const named = code === 'TIMELINE_TOO_LONG' || code === 'ZERO_LENGTH';
  return { kind: 'error', key: named ? `subtitles.error.rejected.${code}` : 'subtitles.error.rejected' };
}
