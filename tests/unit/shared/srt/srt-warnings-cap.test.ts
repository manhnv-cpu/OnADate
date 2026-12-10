// A damaged or hostile file must not return millions of warnings (review M1): only the first MAX_SRT_WARNINGS are kept, silently.
import { describe, expect, it } from 'vitest';
import { MAX_SRT_WARNINGS, parseSrt } from '@shared/srt/srt';

const VALID = '1\n00:00:01,000 --> 00:00:02,000\nA\n';

describe('srt warnings cap', () => {
  it('test_srt_parse_keeps_only_the_first_200_warnings_and_still_returns_the_good_cue', () => {
    // Arrange: 1000 junk blocks of one line (block k starts on line 2k+1), then one valid cue
    const text = `${'junk\n\n'.repeat(1000)}${VALID}`;
    // Act
    const { cues, warnings } = parseSrt(text);
    // Assert: the cap is the literal 200, the first ones in file order are kept, the cue is not lost
    expect(MAX_SRT_WARNINGS).toBe(200);
    expect(warnings).toHaveLength(200);
    expect(warnings[0]).toEqual({ line: 1, reason: 'bad-timestamp' });
    expect(warnings[199]).toEqual({ line: 399, reason: 'bad-timestamp' });
    expect(cues).toHaveLength(1);
  });

  it('test_srt_parse_exactly_200_warnings_are_all_returned', () => {
    // Arrange
    const text = `${'junk\n\n'.repeat(200)}${VALID}`;
    // Act
    const { warnings } = parseSrt(text);
    // Assert
    expect(warnings).toHaveLength(200);
  });
});
