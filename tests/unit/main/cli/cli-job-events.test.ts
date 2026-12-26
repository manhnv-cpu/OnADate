// beto-cli `render`: the job runner's events become JSON lines on stdout (FR-001 AC 3). One job is watched; its progress is one line per event,
// its end is the outcome `runCliRender` turns into the last line. An error line carries a code and a short reason token, never message text.
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { fail } from '@shared/app-error';
import type { AppError } from '@shared/ipc-contract';
import { cliErrorLine, createCliJobEvents } from '../../../../src/main/cli/cli-job-events';

function sink(): { stream: Writable; lines: () => unknown[] } {
  const chunks: string[] = [];
  const stream = new Writable({ write: (c: Buffer, _e, done) => (chunks.push(c.toString('utf8')), done()) });
  return { stream, lines: () => chunks.join('').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as unknown) };
}
const errorOf = (code: Parameters<typeof fail>[0], message: string, details?: Record<string, unknown>): AppError => {
  const r = fail(code, message, details);
  if (r.ok) throw new Error('unreachable');
  return r.error;
};
const base = (jobId: string) => ({ jobId, kind: 'export' as const });

describe('cliJobEvents', () => {
  it('test_cliJobEvents_progress_becomes_one_json_line_per_event', () => {
    // Arrange
    const { stream, lines } = sink();
    const events = createCliJobEvents(stream);
    events.watch('job-1');
    // Act
    events.emit('job:progress', { ...base('job-1'), ratio: 0.25, outTimeUs: 1_000_000, speed: 2.5, etaSec: 7 });
    events.emit('job:progress', { ...base('job-1'), ratio: 0.5, outTimeUs: 2_000_000 });
    // Assert: type + the payload's numbers, nothing else (no jobId, no kind)
    expect(lines()).toEqual([
      { type: 'progress', ratio: 0.25, outTimeUs: 1_000_000, speed: 2.5, etaSec: 7 },
      { type: 'progress', ratio: 0.5, outTimeUs: 2_000_000 },
    ]);
  });

  it('test_cliJobEvents_done_resolves_wait_with_the_output_path_and_prints_nothing', async () => {
    // Arrange
    const { stream, lines } = sink();
    const events = createCliJobEvents(stream);
    events.watch('job-1');
    // Act
    events.emit('job:done', { ...base('job-1'), result: { outputPath: '/out/a.mp4' } });
    // Assert: the last line (done / error) is the caller's to write
    await expect(events.wait('job-1')).resolves.toEqual({ done: true, outputPath: '/out/a.mp4' });
    expect(lines()).toEqual([]);
  });

  it('test_cliJobEvents_failed_resolves_wait_with_the_error_even_when_it_came_before_wait', async () => {
    // Arrange: a job that fails before the caller got to wait()
    const events = createCliJobEvents(sink().stream);
    const error = errorOf('JOB_CANCELLED', 'The job was cancelled');
    // Act
    events.emit('job:failed', { ...base('job-1'), error });
    // Assert
    await expect(events.wait('job-1')).resolves.toEqual({ done: false, error });
  });

  it('test_cliJobEvents_events_of_other_jobs_are_ignored', async () => {
    // Arrange
    const { stream, lines } = sink();
    const events = createCliJobEvents(stream);
    events.watch('job-1');
    // Act: job-2 progresses, then finishes; job-1 has not
    events.emit('job:progress', { ...base('job-2'), ratio: 0.9, outTimeUs: 9 });
    events.emit('job:done', { ...base('job-2'), result: { outputPath: '/out/other.mp4' } });
    let settled = false;
    void events.wait('job-1').then(() => (settled = true));
    await new Promise((r) => setTimeout(r, 10));
    // Assert: no line for job-2, job-1's wait is still pending
    expect(lines()).toEqual([]);
    expect(settled).toBe(false);
    events.emit('job:done', { ...base('job-1'), result: { outputPath: '/out/a.mp4' } });
    await expect(events.wait('job-1')).resolves.toEqual({ done: true, outputPath: '/out/a.mp4' });
  });

  it('test_cliJobEvents_failed_prints_code_and_reason_only', () => {
    // Arrange: an error whose message and other details hold a path and text (they must not reach the line)
    const error = errorOf('MEDIA_NOT_FOUND', 'Cannot read /Users/ann/secret/clip.mp4', { reason: 'missing', path: '/Users/ann/secret/clip.mp4', stderrTail: 'ffmpeg said /Users/ann' });
    // Act
    const line = cliErrorLine(error);
    // Assert
    expect(line).toEqual({ type: 'error', code: 'MEDIA_NOT_FOUND', reason: 'missing' });
    expect(JSON.stringify(line)).not.toContain('/Users');
  });

  it('test_cliJobEvents_failed_drops_a_reason_that_is_not_a_short_token', () => {
    // Arrange: a free-text reason (the audio guard sets one) could quote a path
    const error = errorOf('INTERNAL', 'x', { reason: 'cannot decode /Users/ann/clip.mp4: bad' });
    // Act + Assert
    expect(cliErrorLine(error)).toEqual({ type: 'error', code: 'INTERNAL' });
  });

  it('test_cliJobEvents_cancelled_error_line_has_the_code_and_no_reason', () => {
    // Arrange + Act + Assert
    expect(cliErrorLine(errorOf('JOB_CANCELLED', 'The job was cancelled'))).toEqual({ type: 'error', code: 'JOB_CANCELLED' });
  });
});
