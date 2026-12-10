// What the user reads when an SRT import or export goes wrong or half-right (owner addition A, 2026-11-27): a typed message from the error
// code + `details.reason`, the numbered lines of the skipped cues, and the one hint that more lines were dropped silently (the cap of 200).
import { describe, expect, it } from 'vitest';
import { MAX_SRT_WARNINGS } from '@shared/srt/srt';
import { catalog } from '../../../../src/renderer/i18n/i18n';
import { exportDoneNotice, exportTooManyNotice, failureNotice, importDoneNotice, rejectedNotice } from '../../../../src/renderer/features/subtitles/subtitle-messages';
import type { SubtitleNotice } from '../../../../src/renderer/features/subtitles/subtitle-messages';

const err = (code: string, reason?: string) => ({ code: code as never, message: 'ignored', retryable: false, ...(reason === undefined ? {} : { details: { reason } }) });
const parseError = (details: Record<string, unknown>) => ({ code: 'SRT_PARSE_ERROR' as const, message: 'ignored', retryable: false, details });
const warn = (line: number, reason = 'bad-timestamp') => ({ line, reason });
const keysOf = (n: SubtitleNotice): string[] => [n.key, ...(n.lines ?? []).map((l) => l.reasonKey), ...(n.listKey ? [n.listKey] : [])];

describe('subtitleMessages', () => {
  it('test_subtitleMessages_each_typed_failure_has_its_own_message', () => {
    // Arrange + Act
    const keys = [
      failureNotice(err('SRT_PARSE_ERROR'), 'import').key,
      failureNotice(err('SRT_ENCODING_UNSUPPORTED'), 'import').key,
      failureNotice(err('VALIDATION_ERROR', 'srt-too-large'), 'import').key,
      failureNotice(err('VALIDATION_ERROR', 'srt-too-many-cues'), 'import').key,
      failureNotice(err('IO_PERMISSION_DENIED', 'not-granted'), 'import').key,
      failureNotice(err('IO_PERMISSION_DENIED', 'not-granted'), 'export').key,
      failureNotice(err('DISK_FULL'), 'export').key,
    ];
    // Assert: seven different, specific messages; a refused file says whether it could not be read or not be written (UI review L5)
    expect(keys).toEqual([
      'subtitles.error.SRT_PARSE_ERROR',
      'subtitles.error.SRT_ENCODING_UNSUPPORTED',
      'subtitles.error.srt-too-large',
      'subtitles.error.srt-too-many-cues',
      'subtitles.error.IO_PERMISSION_DENIED.import',
      'subtitles.error.IO_PERMISSION_DENIED.export',
      'subtitles.error.DISK_FULL',
    ]);
    expect(new Set(keys).size).toBe(7);
  });

  it('test_subtitleMessages_unknown_code_or_reason_reads_as_the_generic_message_never_the_raw_text', () => {
    // Arrange + Act
    const unknown = failureNotice(err('INTERNAL'), 'import');
    const strange = failureNotice(err('VALIDATION_ERROR', 'a path /Users/x/secret.srt'), 'import');
    // Assert: a fixed key, nothing from `message` or `details` leaks into params
    expect(unknown).toEqual({ kind: 'error', key: 'subtitles.error.generic' });
    expect(strange).toEqual({ kind: 'error', key: 'subtitles.error.generic' });
  });

  it('test_subtitleMessages_import_done_without_warnings_says_how_many_cues', () => {
    expect(importDoneNotice(98, [])).toEqual({ kind: 'info', key: 'subtitles.import.done', params: { count: 98 } });
  });

  it('test_subtitleMessages_import_done_with_warnings_lists_every_skipped_line_with_its_reason', () => {
    // Arrange: the fixture of AC-018: 98 good cues, bad blocks at lines 146 and 282
    const n = importDoneNotice(98, [warn(146), warn(282, 'end-not-after-start')]);
    // Assert
    expect(n.kind).toBe('warning');
    expect(n.key).toBe('subtitles.import.doneWithSkipped');
    expect(n.params).toEqual({ count: 98, skipped: 2 });
    expect(n.lines).toEqual([
      { line: 146, reasonKey: 'subtitles.warning.bad-timestamp' },
      { line: 282, reasonKey: 'subtitles.warning.end-not-after-start' },
    ]);
  });

  it('test_subtitleMessages_200_warnings_say_at_least_200_and_199_give_the_exact_count', () => {
    // Arrange: the parser stops listing at 200 (srt.ts), so 200 received means "200 or more" (owner decision D6: no contract change)
    const many = (n: number) => Array.from({ length: n }, (_, k) => warn(k * 4 + 2));
    // Act
    const full = importDoneNotice(5, many(MAX_SRT_WARNINGS));
    const almost = importDoneNotice(5, many(MAX_SRT_WARNINGS - 1));
    // Assert: "at least 200" with all 200 lines listed; 199 is an exact count
    expect([full.key, full.params, full.lines?.length]).toEqual(['subtitles.import.doneWithSkippedAtLeast', { count: 5, max: 200 }, 200]);
    expect([almost.key, almost.params]).toEqual(['subtitles.import.doneWithSkipped', { count: 5, skipped: 199 }]);
  });

  it('test_subtitleMessages_parse_error_lists_the_skipped_lines_main_sent_in_details', () => {
    // Arrange: SRT_PARSE_ERROR with `details.warnings` (owner decision D8)
    const n = failureNotice(parseError({ warnings: [warn(2, 'end-not-after-start'), warn(5)] }), 'import');
    // Assert: the parse message, the list header with the count, each line with its reason
    expect([n.key, n.listKey, n.params]).toEqual(['subtitles.error.SRT_PARSE_ERROR', 'subtitles.error.SRT_PARSE_ERROR.lines', { skipped: 2, max: MAX_SRT_WARNINGS }]);
    expect(n.lines).toEqual([{ line: 2, reasonKey: 'subtitles.warning.end-not-after-start' }, { line: 5, reasonKey: 'subtitles.warning.bad-timestamp' }]);
    const capped = failureNotice(parseError({ warnings: Array.from({ length: MAX_SRT_WARNINGS }, (_, k) => warn(k + 1)) }), 'import');
    expect(capped.listKey).toBe('subtitles.error.SRT_PARSE_ERROR.linesAtLeast');
  });

  it('test_subtitleMessages_parse_error_details_that_are_not_line_numbers_are_ignored', () => {
    // Arrange: anything that is not { line: positive integer, reason: string } is dropped; a list longer than the cap is cut
    const odd = failureNotice(parseError({ warnings: [{ line: '3', reason: 'x' }, { line: 1.5, reason: 'bad-timestamp' }, { line: 7, reason: 42 }, 'line 9', null, warn(11)] }), 'import');
    const notList = failureNotice(parseError({ warnings: 'nope' }), 'import');
    const tooLong = failureNotice(parseError({ warnings: Array.from({ length: 500 }, (_, k) => warn(k + 1)) }), 'import');
    // Assert
    expect(odd.lines).toEqual([{ line: 11, reasonKey: 'subtitles.warning.bad-timestamp' }]);
    expect([notList.key, notList.lines, notList.listKey]).toEqual(['subtitles.error.SRT_PARSE_ERROR', undefined, undefined]);
    expect(tooLong.lines).toHaveLength(MAX_SRT_WARNINGS);
  });

  it('test_subtitleMessages_each_warning_reason_of_the_parser_has_its_own_message', () => {
    // Act
    const keys = importDoneNotice(1, [warn(2), warn(6, 'end-not-after-start'), warn(10, 'empty-text')]).lines?.map((l) => l.reasonKey);
    // Assert: the three reasons of srt.ts, none read as "unknown"
    expect(keys).toEqual(['subtitles.warning.bad-timestamp', 'subtitles.warning.end-not-after-start', 'subtitles.warning.empty-text']);
  });

  it('test_subtitleMessages_an_unknown_warning_reason_reads_as_a_generic_reason', () => {
    expect(importDoneNotice(1, [warn(2, 'something-new')]).lines).toEqual([{ line: 2, reasonKey: 'subtitles.warning.unknown' }]);
  });

  it('test_subtitleMessages_rejected_edit_names_a_cue_ending_before_its_start_or_a_timeline_past_60_minutes_and_nothing_else', () => {
    expect(rejectedNotice({ details: { violations: [{ code: 'TIMELINE_TOO_LONG', message: 'x' }] } }).key).toBe('subtitles.error.rejected.TIMELINE_TOO_LONG');
    expect(rejectedNotice({ details: { violations: [{ code: 'ZERO_LENGTH' }] } }).key).toBe('subtitles.error.rejected.ZERO_LENGTH');
    expect(rejectedNotice({ details: { violations: [{ code: 'REF_MISSING' }] } }).key).toBe('subtitles.error.rejected');
    expect(rejectedNotice({}).key).toBe('subtitles.error.rejected');
    expect(rejectedNotice({ details: { violations: 'nope' } }).key).toBe('subtitles.error.rejected');
  });

  it('test_subtitleMessages_export_done_says_how_many_cues', () => {
    expect(exportDoneNotice(12)).toEqual({ kind: 'info', key: 'subtitles.export.done', params: { count: 12 } });
    expect(exportTooManyNotice(20_001)).toEqual({ kind: 'error', key: 'subtitles.export.tooMany', params: { max: 20_000, count: 20_001 } });
  });

  it('test_subtitleMessages_every_key_exists_in_both_languages', () => {
    // Arrange: every notice the module can build
    const notices = [
      failureNotice(err('SRT_PARSE_ERROR'), 'import'), failureNotice(err('SRT_ENCODING_UNSUPPORTED'), 'import'), failureNotice(err('VALIDATION_ERROR', 'srt-too-large'), 'import'),
      failureNotice(err('VALIDATION_ERROR', 'srt-too-many-cues'), 'import'), failureNotice(err('IO_PERMISSION_DENIED'), 'import'), failureNotice(err('IO_PERMISSION_DENIED'), 'export'), failureNotice(err('DISK_FULL'), 'export'), failureNotice(err('INTERNAL'), 'export'),
      failureNotice(parseError({ warnings: [warn(1)] }), 'import'), failureNotice(parseError({ warnings: Array.from({ length: MAX_SRT_WARNINGS }, (_, k) => warn(k + 1)) }), 'import'), exportTooManyNotice(20_001),
      rejectedNotice({}), rejectedNotice({ details: { violations: [{ code: 'TIMELINE_TOO_LONG' }] } }), rejectedNotice({ details: { violations: [{ code: 'ZERO_LENGTH' }] } }), importDoneNotice(1, []), importDoneNotice(1, [warn(1), warn(2, 'end-not-after-start'), warn(3, 'empty-text'), warn(4, 'x')]), importDoneNotice(1, Array.from({ length: MAX_SRT_WARNINGS }, (_, k) => warn(k))), exportDoneNotice(1),
    ];
    // Act + Assert
    const missing = notices.flatMap(keysOf).filter((k) => !(k in catalog.vi) || !(k in catalog.en));
    expect(missing).toEqual([]);
  });
});
