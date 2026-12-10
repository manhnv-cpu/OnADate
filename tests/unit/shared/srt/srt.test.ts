// SRT decode / parse / serialize (FR-017, FR-018, AC-018, AC-020 data part; OQ-012 decided 2026-11-27).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeSrtBytes, parseSrt, serializeSrt } from '@shared/srt/srt';

const fixture = (name: string): Uint8Array => new Uint8Array(readFileSync(resolve(__dirname, '../../../fixtures/srt', name)));
const decoded = (name: string): string => {
  const r = decodeSrtBytes(fixture(name));
  if (!r.ok) throw new Error(`fixture ${name} did not decode: ${r.error.code}`);
  return r.data;
};
const utf16 = (text: string, bigEndian: boolean): Uint8Array => {
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes.set(bigEndian ? [0xfe, 0xff] : [0xff, 0xfe]);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(2 + i * 2, text.charCodeAt(i), !bigEndian);
  return bytes;
};
const ONE = '1\n00:00:01,000 --> 00:00:02,000\nA\n';

describe('srt parse', () => {
  it('test_srt_parse_100_cues_2_bad_returns_98_cues_and_2_line_warnings', () => {
    // Arrange: cue 37 has an unreadable time, cue 71 ends before it starts; every cue is 4 lines, so the time lines are 146 and 282
    const text = decoded('100-cues-2-bad.srt');
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(cues).toHaveLength(98);
    expect(warnings).toEqual([
      { line: 146, reason: 'bad-timestamp' },
      { line: 282, reason: 'end-not-after-start' },
    ]);
    expect(cues[0]).toEqual({ startUs: 137_000, endUs: 1_637_000, text: 'Xin chào, đây là câu thoại số 1' });
  });

  it('test_srt_ms_to_us_is_exact_times_1000', () => {
    // Arrange
    const text = '1\n00:00:01,234 --> 00:00:02,005\nA\n\n2\n99:59:59,999 --> 100:00:00,000\nB\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(warnings).toEqual([]);
    expect(cues.map((c) => [c.startUs, c.endUs])).toEqual([
      [1_234_000, 2_005_000],
      [359_999_999_000, 360_000_000_000],
    ]);
  });

  it('test_srt_parse_crlf_missing_index_and_position_tail_are_accepted', () => {
    // Arrange: CRLF line ends, no index line on the second cue, a "X1:" position tail some editors add
    const text = '1\r\n00:00:01,000 --> 00:00:02,000\r\nHai dòng\r\nthứ hai\r\n\r\n00:00:03,000 --> 00:00:04,000 X1:100 X2:200\r\nB\r\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(warnings).toEqual([]);
    expect(cues.map((c) => c.text)).toEqual(['Hai dòng\nthứ hai', 'B']);
  });

  it('test_srt_parse_end_equal_to_start_warns_end_not_after_start', () => {
    // Arrange: a cue of zero length would never show
    const text = '1\n00:00:02,000 --> 00:00:02,000\nA\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(cues).toEqual([]);
    expect(warnings).toEqual([{ line: 2, reason: 'end-not-after-start' }]);
  });

  it('test_srt_parse_cue_without_visible_text_warns_empty_text', () => {
    // Arrange: a cue of spaces only, then a good cue
    const text = '1\n00:00:01,000 --> 00:00:02,000\n   \n\n2\n00:00:03,000 --> 00:00:04,000\nB\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(cues).toHaveLength(1);
    expect(warnings).toEqual([{ line: 2, reason: 'empty-text' }]);
  });

  it('test_srt_parse_cue_of_zero_width_characters_only_warns_empty_text_like_the_overlay_rule', () => {
    // Arrange: nothing would be drawn, so the cue is refused here instead of becoming an invisible item
    const text = '1\n00:00:01,000 --> 00:00:02,000\n\u200b\u200d\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(cues).toEqual([]);
    expect(warnings).toEqual([{ line: 2, reason: 'empty-text' }]);
  });

  it('test_srt_parse_minutes_or_seconds_over_59_warn_bad_timestamp', () => {
    // Arrange
    const text = '1\n00:60:00,000 --> 01:00:01,000\nA\n\n2\n00:00:61,000 --> 00:01:05,000\nB\n';
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert
    expect(cues).toEqual([]);
    expect(warnings.map((w) => w.reason)).toEqual(['bad-timestamp', 'bad-timestamp']);
  });

  it('test_srt_parse_text_with_no_cue_at_all_returns_no_cues', () => {
    // Arrange + Act
    const { cues } = parseSrt('just a note\nnot a subtitle file\n');
    // Assert
    expect(cues).toEqual([]);
  });
});

describe('srt serialize', () => {
  it('test_srt_serialize_then_parse_same_cues', () => {
    // Arrange: two lines in a cue, Vietnamese text, one cue longer than an hour
    const cues = [
      { startUs: 137_000, endUs: 1_637_000, text: 'Xin chào\nthế giới' },
      { startUs: 3_600_001_000, endUs: 3_725_999_000, text: 'Đẹp quá' },
    ];
    // Act
    const text = serializeSrt(cues);
    const back = parseSrt(text);
    // Assert
    expect(back.warnings).toEqual([]);
    expect(back.cues).toEqual(cues);
    expect(text.startsWith('1\n00:00:00,137 --> 00:00:01,637\nXin chào\nthế giới\n\n2\n')).toBe(true);
  });

  it('test_srt_serialize_blank_line_inside_a_cue_does_not_split_it', () => {
    // Arrange: a blank line would end the cue when read back
    const cues = [{ startUs: 0, endUs: 1_000_000, text: 'một\n\n  \nhai' }];
    // Act
    const back = parseSrt(serializeSrt(cues));
    // Assert
    expect(back.cues.map((c) => c.text)).toEqual(['một\nhai']);
  });
});

describe('srt decode', () => {
  it('test_srt_decode_utf16le_bom_ok', () => {
    // Arrange + Act
    const text = decoded('utf16le-bom.srt');
    const { cues } = parseSrt(text);
    // Assert: the BOM is not part of the text
    expect(text.startsWith('1\n')).toBe(true);
    expect(cues.map((c) => c.text)).toEqual(['Tiếng Việt có dấu: ắ ằ ẳ đ Đ', 'Hai dòng\nthứ hai']);
  });

  it('test_srt_decode_utf16be_bom_ok', () => {
    // Arrange + Act
    const r = decodeSrtBytes(utf16(ONE, true));
    // Assert
    expect(r).toEqual({ ok: true, data: ONE });
  });

  it('test_srt_decode_utf8_with_and_without_bom_ok', () => {
    // Arrange
    const plain = new TextEncoder().encode(ONE);
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...plain]);
    // Act + Assert
    expect(decodeSrtBytes(plain)).toEqual({ ok: true, data: ONE });
    expect(decodeSrtBytes(withBom)).toEqual({ ok: true, data: ONE });
  });

  it('test_srt_decode_windows1258_returns_SRT_ENCODING_UNSUPPORTED', () => {
    // Arrange + Act
    const r = decodeSrtBytes(fixture('windows-1258.srt'));
    // Assert
    expect(r.ok).toBe(false);
    expect(r.ok ? null : r.error.code).toBe('SRT_ENCODING_UNSUPPORTED');
  });

  it('test_srt_decode_utf16_without_bom_returns_SRT_ENCODING_UNSUPPORTED', () => {
    // Arrange: UTF-16 text with the BOM cut off is valid UTF-8 full of NULs; it must not be accepted as UTF-8
    const noBom = utf16(ONE, false).slice(2);
    // Act
    const r = decodeSrtBytes(noBom);
    // Assert
    expect(r.ok ? null : r.error.code).toBe('SRT_ENCODING_UNSUPPORTED');
  });

  it('test_srt_decode_utf16_odd_length_returns_SRT_ENCODING_UNSUPPORTED', () => {
    // Arrange: BOM + 3 bytes is not whole UTF-16 units
    // Act
    const r = decodeSrtBytes(new Uint8Array([0xff, 0xfe, 0x31, 0x00, 0x32]));
    // Assert
    expect(r.ok ? null : r.error.code).toBe('SRT_ENCODING_UNSUPPORTED');
  });
});
