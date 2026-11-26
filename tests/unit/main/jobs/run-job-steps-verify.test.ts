// runJobSteps: the frame-count check after a segment step (review M-2, PM ruling: fail, never pad) and the logging of a step that
// could not be started (review L-3). `run` is a recorder the test drives; the check is an ffprobe process run through the same `run`.
import { describe, expect, it, vi } from 'vitest';
import type { ProcessOutcome, RunProcessOptions, RunningProcess } from '../../../../src/main/ffmpeg/run-process';
import { runJobSteps } from '../../../../src/main/jobs/run-job-steps';
import type { JobStep } from '../../../../src/main/jobs/job-types';

type Call = { options: RunProcessOptions; settle(o: ProcessOutcome): void; cancelled: boolean };
function fakeRuns(throwOnCall?: Error & { callNo?: number }) {
  const calls: Call[] = [];
  const run = (options: RunProcessOptions): RunningProcess => {
    if (throwOnCall && throwOnCall.callNo === calls.length + 1) throw throwOnCall;
    let settle: (o: ProcessOutcome) => void = () => undefined;
    const done = new Promise<ProcessOutcome>((resolve) => void (settle = resolve));
    const entry: Call = { options, settle, cancelled: false };
    calls.push(entry);
    return { pid: 2000 + calls.length, cancel: () => { entry.cancelled = true; settle({ kind: 'cancelled' }); }, done };
  };
  return { calls, run };
}
const SEG = '/private/tmp/export-AbCdEf/seg-0000.mp4';
const segment = (frames = 300): JobStep => ({ args: ['seg'], durationUs: 10_000_000, weight: 1, verifyFrames: { path: SEG, frames } });
const mux: JobStep = { args: ['mux'], durationUs: 10_000_000, weight: 1 };
const ok: ProcessOutcome = { kind: 'ok', stdout: '' };
const base = { binPath: '/bin/ffmpeg', probePath: '/bin/ffprobe', watchdogMs: 60_000, onUpdate: (): void => undefined };

describe('runJobSteps segment frame count', () => {
  it('test_runJobSteps_segment_with_fewer_frames_than_planned_ends_with_reason_segment_frame_count_and_no_mux', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [segment(300), mux], totalUs: 20_000_000, run: f.run });
    // Act: the segment process exits 0, ffprobe counts 299 frames
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle({ kind: 'ok', stdout: '299\n' });
    // Assert
    expect(await r.done).toEqual({ kind: 'segment-frame-count' });
    expect(f.calls).toHaveLength(2); // the mux step never started
  });

  it('test_runJobSteps_segment_with_the_planned_frames_goes_on_to_the_next_step', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [segment(300), mux], totalUs: 20_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle({ kind: 'ok', stdout: '300\n' });
    await vi.waitFor(() => expect(f.calls).toHaveLength(3));
    f.calls[2]?.settle(ok);
    // Assert: the probe read the segment file with ffprobe, through the spawn policy's whitelists
    expect(await r.done).toEqual({ kind: 'ok', stdout: '' });
    const probe = f.calls[1]?.options;
    expect(probe).toMatchObject({ bin: 'ffprobe', binPath: '/bin/ffprobe' });
    expect(probe?.args).toEqual(expect.arrayContaining(['-protocol_whitelist', 'file,pipe', '-i', SEG, '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames']));
    expect(f.calls[2]?.options.args).toEqual(['mux']);
  });

  it.each(['N/A\n', '', 'lots\n', '300.5\n'])('test_runJobSteps_unreadable_frame_count_fails_closed (%j)', async (stdout) => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [segment(300), mux], totalUs: 20_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle({ kind: 'ok', stdout });
    // Assert
    expect(await r.done).toEqual({ kind: 'segment-frame-count' });
    expect(f.calls).toHaveLength(2);
  });

  it('test_runJobSteps_frame_count_mismatch_logs_step_expected_and_actual_as_numbers_only', async () => {
    // Arrange: the second step (index 1) is the segment that comes up one frame short
    const f = fakeRuns();
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const r = runJobSteps({ ...base, steps: [mux, segment(300), mux], totalUs: 30_000_000, run: f.run, log });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(3));
    f.calls[2]?.settle({ kind: 'ok', stdout: '299\n' });
    await r.done;
    // Assert: numbers only, no path, no ffprobe text
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.error.mock.calls[0]?.[1]).toEqual({ step: 1, expected: 300, actual: 299 });
    expect(JSON.stringify(log.error.mock.calls)).not.toMatch(/\/private|seg-0000|nb_frames/);
  });

  it('test_runJobSteps_unreadable_frame_count_logs_step_and_expected_without_an_actual', async () => {
    // Arrange
    const f = fakeRuns();
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const r = runJobSteps({ ...base, steps: [segment(300), mux], totalUs: 20_000_000, run: f.run, log });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle({ kind: 'ok', stdout: 'N/A\n' });
    await r.done;
    // Assert: the garbage text is not copied into the log
    expect(log.error.mock.calls[0]?.[1]).toEqual({ step: 0, expected: 300 });
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('N/A');
  });

  it('test_runJobSteps_probe_process_failure_is_returned_as_is', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [segment(), mux], totalUs: 20_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle({ kind: 'timeout' });
    // Assert
    expect(await r.done).toEqual({ kind: 'timeout' });
  });

  it('test_runJobSteps_cancel_while_the_frame_count_is_read_returns_cancelled', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [segment(), mux], totalUs: 20_000_000, run: f.run });
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    // Act
    r.cancel();
    // Assert
    expect(await r.done).toEqual({ kind: 'cancelled' });
    expect(f.calls[1]?.cancelled).toBe(true);
  });

  it('test_runJobSteps_step_with_a_check_but_no_probe_binary_is_a_spawn_error_not_a_pass', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, probePath: undefined, steps: [segment(), mux], totalUs: 20_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    // Assert
    expect(await r.done).toMatchObject({ kind: 'spawn-error' });
    expect(f.calls).toHaveLength(1);
  });
});

describe('runJobSteps start failure', () => {
  it('test_runJobSteps_step_that_cannot_start_logs_the_error_code_and_step_index_only', async () => {
    // Arrange: the thrown error carries a path in its message, which must not reach the log
    const boom = Object.assign(new Error('/Users/secret/clip.mp4 exploded'), { code: 'EMFILE', callNo: 2 });
    const f = fakeRuns(boom);
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const r = runJobSteps({ ...base, steps: [mux, mux], totalUs: 20_000_000, run: f.run, log });
    // Act
    f.calls[0]?.settle(ok);
    const outcome = await r.done;
    // Assert
    expect(outcome).toEqual({ kind: 'spawn-error', errno: undefined });
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.error.mock.calls[0]?.[1]).toEqual({ code: 'EMFILE', step: 1 });
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('/Users');
  });

  it('test_runJobSteps_step_that_cannot_start_for_an_unnamed_reason_logs_an_errno_shaped_code', async () => {
    // Arrange: a plain Error carries no errno; the log line must still hold a code-shaped word, not "Error"
    const boom = Object.assign(new Error('/Users/secret/clip.mp4 exploded'), { callNo: 1 });
    const f = fakeRuns(boom);
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const r = runJobSteps({ ...base, steps: [mux], totalUs: 10_000_000, run: f.run, log });
    // Act
    await r.done;
    // Assert
    expect(log.error.mock.calls[0]?.[1]).toEqual({ code: 'EUNKNOWN', step: 0 });
  });
});
