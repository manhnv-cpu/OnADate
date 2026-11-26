// jobErrorFor for the outcome of a segment whose frame count is not the planned one (review M-2, PM ruling): FFMPEG_EXIT_NONZERO with
// the fixed reason `segment-frame-count`; the renderer gets no count, no path.
import { describe, expect, it, vi } from 'vitest';
import { jobErrorFor } from '../../../../src/main/jobs/job-errors';

describe('jobErrorFor segment-frame-count', () => {
  it('test_jobErrorFor_segment_frame_count_is_FFMPEG_EXIT_NONZERO_with_reason_and_a_code_only_log_line', () => {
    // Arrange
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    // Act
    const error = jobErrorFor('export', { kind: 'segment-frame-count' }, log);
    // Assert
    expect(error).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'segment-frame-count' } });
    expect(JSON.stringify(error)).not.toMatch(/\/Users|\d{3,}/);
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.error.mock.calls[0]?.[1]).toEqual({ kind: 'export' });
  });
});
