// runJobSteps: several ffmpeg processes in sequence behind ONE RunningProcess (P08 segment export). `run` is a recorder the test drives.
import { describe, expect, it, vi } from 'vitest';
import type { ProgressUpdate } from '../../../../src/main/ffmpeg/progress-parser';
import type { ProcessOutcome, RunProcessOptions, RunningProcess } from '../../../../src/main/ffmpeg/run-process';
import { runJobSteps } from '../../../../src/main/jobs/run-job-steps';
import type { JobStep } from '../../../../src/main/jobs/job-types';

function fakeRuns(failOnCall?: number) {
  const calls: { options: RunProcessOptions; settle(o: ProcessOutcome): void; cancelled: boolean }[] = [];
  const run = (options: RunProcessOptions): RunningProcess => {
    if (failOnCall === calls.length + 1) throw new Error('spawn blew up');
    let settle: (o: ProcessOutcome) => void = () => undefined;
    const done = new Promise<ProcessOutcome>((resolve) => void (settle = resolve));
    const entry = { options, settle, cancelled: false };
    calls.push(entry);
    return { pid: 1000 + calls.length, cancel: () => { entry.cancelled = true; settle({ kind: 'cancelled' }); }, done };
  };
  return { calls, run };
}
const step = (o: Partial<JobStep> = {}): JobStep => ({ args: ['-i', 'x'], durationUs: 25_000_000, weight: 1, ...o });
const ok: ProcessOutcome = { kind: 'ok', stdout: '' };
const base = { binPath: '/bin/ffmpeg', watchdogMs: 60_000, onUpdate: (): void => undefined };

describe('runJobSteps', () => {
  it('test_runJobSteps_runs_steps_in_order_one_at_a_time', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step({ args: ['a'] }), step({ args: ['b'] }), step({ args: ['c'] })], totalUs: 75_000_000, run: f.run });
    // Act + Assert: only the first process exists until it ends
    expect(f.calls.map((c) => c.options.args)).toEqual([['a']]);
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    expect(f.calls.map((c) => c.options.args)).toEqual([['a'], ['b']]);
    f.calls[1]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(3));
    f.calls[2]?.settle(ok);
    expect(await r.done).toEqual({ kind: 'ok', stdout: '' });
  });

  it('test_runJobSteps_each_process_gets_own_timeout_and_watchdog', async () => {
    // Arrange: a 25 s step gets the 120 s floor, an explicit step.timeoutMs wins
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step(), step({ timeoutMs: 5_000 })], totalUs: 50_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.settle(ok);
    await r.done;
    // Assert
    expect(f.calls.map((c) => c.options.timeoutMs)).toEqual([120_000, 5_000]);
    expect(f.calls.map((c) => c.options.progress?.watchdogMs)).toEqual([60_000, 60_000]);
    expect(f.calls.every((c) => c.options.bin === 'ffmpeg' && c.options.binPath === '/bin/ffmpeg')).toBe(true);
  });

  it.each<[string, ProcessOutcome]>([
    ['exit', { kind: 'exit', code: 1, reason: 'unknown', tail: [] }],
    ['signal', { kind: 'signal', signal: 'SIGKILL', tail: [] }],
  ])('test_runJobSteps_first_failure_returned_later_steps_not_started (%s)', async (_name, outcome) => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step(), step(), step()], totalUs: 75_000_000, run: f.run });
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    // Act
    f.calls[1]?.settle(outcome);
    // Assert
    expect(await r.done).toEqual(outcome);
    expect(f.calls).toHaveLength(2);
  });

  it('test_runJobSteps_cancel_during_step_cancels_it_no_next_step', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step(), step()], totalUs: 50_000_000, run: f.run });
    // Act
    r.cancel();
    // Assert
    expect(await r.done).toEqual({ kind: 'cancelled' });
    expect(f.calls[0]?.cancelled).toBe(true);
    expect(f.calls).toHaveLength(1);
  });

  it('test_runJobSteps_cancel_between_steps_returns_cancelled', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step(), step()], totalUs: 50_000_000, run: f.run });
    // Act: step 1 ends and the cancel arrives before the loop starts step 2
    f.calls[0]?.settle(ok);
    r.cancel();
    // Assert
    expect(await r.done).toEqual({ kind: 'cancelled' });
    expect(f.calls).toHaveLength(1);
  });

  it('test_runJobSteps_sync_throw_on_step2_returns_spawn_error', async () => {
    // Arrange
    const f = fakeRuns(2);
    const r = runJobSteps({ ...base, steps: [step(), step()], totalUs: 50_000_000, run: f.run });
    // Act
    f.calls[0]?.settle(ok);
    // Assert
    expect(await r.done).toEqual({ kind: 'spawn-error', errno: undefined });
  });

  it('test_runJobSteps_exposes_the_pid_of_the_running_step', async () => {
    // Arrange
    const f = fakeRuns();
    const r = runJobSteps({ ...base, steps: [step(), step()], totalUs: 50_000_000, run: f.run });
    expect(r.pid).toBe(1001);
    // Act
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    // Assert
    expect(r.pid).toBe(1002);
    f.calls[1]?.settle(ok);
    await r.done;
  });

  it('test_runJobSteps_progress_aggregated_monotonic_ends_at_totalUs', async () => {
    // Arrange: weights 1 and 3 over a 40 s total; the second step reports a smaller time once (ffmpeg restarts a counter): never goes back
    const f = fakeRuns();
    const seen: ProgressUpdate[] = [];
    const r = runJobSteps({ ...base, steps: [step({ durationUs: 10_000_000, weight: 1 }), step({ durationUs: 30_000_000, weight: 3 })], totalUs: 40_000_000, onUpdate: (u) => void seen.push(u), run: f.run });
    // Act
    f.calls[0]?.options.progress?.onUpdate({ outTimeUs: 5_000_000, speed: 2, done: false }); // half of step 1 = 1/8 of the total
    f.calls[0]?.settle(ok);
    await vi.waitFor(() => expect(f.calls).toHaveLength(2));
    f.calls[1]?.options.progress?.onUpdate({ outTimeUs: 15_000_000, done: false }); // 1/4 + 3/4 * 1/2
    f.calls[1]?.options.progress?.onUpdate({ outTimeUs: 1_000_000, done: false });
    f.calls[1]?.settle(ok);
    await r.done;
    // Assert
    const times = seen.map((u) => u.outTimeUs);
    expect(times[0]).toBe(5_000_000);
    expect(times).toContain(25_000_000); // (1/4 + 3/4 * 1/2) of 40 s
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.at(-1)).toBe(40_000_000);
    expect(seen.at(-1)?.done).toBe(true);
    expect(seen[0]?.speed).toBeCloseTo(2 * ((1 * 40_000_000) / (4 * 10_000_000)), 6); // step speed rescaled to timeline seconds per second
  });
});
