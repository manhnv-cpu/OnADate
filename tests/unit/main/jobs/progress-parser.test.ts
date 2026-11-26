import { describe, expect, it } from 'vitest';
import { parseProgressChunk } from '../../../../src/main/ffmpeg/progress-parser';

describe('progressParser', () => {
  it('test_progressParser_out_time_us_and_speed_parsed', () => {
    // Arrange
    const chunk = 'frame=30\nout_time_us=1500000\nspeed=2.5x\nprogress=continue\n';
    // Act
    const { updates, carry } = parseProgressChunk(chunk, '');
    // Assert
    expect(updates).toEqual([{ outTimeUs: 1_500_000, speed: 2.5, done: false }]);
    expect(carry).toBe('');
  });

  it('test_progressParser_split_chunk_carries_partial_line', () => {
    // Arrange
    const first = parseProgressChunk('out_time_us=1000\nspe', '');
    // Act
    const second = parseProgressChunk('ed=2x\nprogress=continue\n', first.carry);
    // Assert
    expect(first.updates).toEqual([]);
    expect(second.updates).toEqual([{ outTimeUs: 1000, speed: 2, done: false }]);
  });

  it('test_progressParser_progress_end_sets_done', () => {
    // Arrange + Act
    const { updates } = parseProgressChunk('out_time_us=9000000\nspeed=N/A\nprogress=end\n', '');
    // Assert
    expect(updates).toEqual([{ outTimeUs: 9_000_000, done: true }]);
  });

  it('test_progressParser_not_available_time_and_negative_values_become_zero', () => {
    // Arrange + Act
    const { updates } = parseProgressChunk('out_time_us=N/A\nprogress=continue\nout_time_us=-9223372036854775808\nprogress=continue\n', '');
    // Assert
    expect(updates.map((u) => u.outTimeUs)).toEqual([0, 0]);
  });

  it('test_progressParser_two_blocks_in_one_chunk_give_two_updates', () => {
    // Arrange + Act
    const { updates } = parseProgressChunk('out_time_us=1\nprogress=continue\nout_time_us=2\nprogress=end\n', '');
    // Assert
    expect(updates).toEqual([
      { outTimeUs: 1, done: false },
      { outTimeUs: 2, done: true },
    ]);
  });

  it('test_progressParser_carry_is_bounded_when_a_line_never_ends', () => {
    // Arrange + Act
    const { carry } = parseProgressChunk('x'.repeat(100_000), '');
    // Assert
    expect(carry.length).toBeLessThanOrEqual(8192);
  });
});
