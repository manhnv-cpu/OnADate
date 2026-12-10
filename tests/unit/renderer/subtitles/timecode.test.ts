// hh:mm:ss,mmm as the cue list shows and accepts it. Data stays in microseconds; the text is millisecond precision (as in an SRT file).
import { describe, expect, it } from 'vitest';
import { formatTimecode, parseTimecode } from '../../../../src/renderer/features/subtitles/timecode';

describe('timecode', () => {
  it('test_timecode_format_shows_hours_minutes_seconds_and_milliseconds', () => {
    expect(formatTimecode(0)).toBe('00:00:00,000');
    expect(formatTimecode(137_000)).toBe('00:00:00,137');
    expect(formatTimecode(3_661_001_000)).toBe('01:01:01,001');
    expect(formatTimecode(1_234_567)).toBe('00:00:01,235'); // rounded to the nearest millisecond
  });

  it('test_timecode_parse_reads_the_format_back_to_microseconds', () => {
    expect(parseTimecode('00:00:00,137')).toBe(137_000);
    expect(parseTimecode('01:01:01,001')).toBe(3_661_001_000);
    for (const us of [0, 1_000, 59_999_000, 3_599_999_000]) expect(parseTimecode(formatTimecode(us))).toBe(us);
  });

  it('test_timecode_parse_accepts_a_dot_short_forms_and_surrounding_spaces', () => {
    expect(parseTimecode(' 00:00:01.5 ')).toBe(1_500_000); // a short fraction is a fraction, as in srt.ts
    expect(parseTimecode('01:02')).toBe(62_000_000); // mm:ss
    expect(parseTimecode('2:03:04')).toBe(7_384_000_000);
    expect(parseTimecode('00:00')).toBe(0);
  });

  it('test_timecode_parse_rejects_what_is_not_a_time', () => {
    for (const bad of ['', 'abc', '00:61:00,000', '00:00:61,000', '-00:00:01,000', '00:00:01,5000', '1', '00:00:00:00', '１２:00:00,000']) {
      expect({ bad, parsed: parseTimecode(bad) }).toEqual({ bad, parsed: null });
    }
  });
});
