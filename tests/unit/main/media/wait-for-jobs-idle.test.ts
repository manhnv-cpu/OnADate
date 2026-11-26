// Regression for T-038: the integration harness `idle()` threw "jobs did not finish in time" on a healthy run after the
// host slept (wall clock jumped, every overdue timer fired at once). Clock and sleep are fakes: no real waiting.
import { describe, expect, it } from 'vitest';
import { waitForJobsIdle } from '../../../integration/media/wait-for-jobs-idle';
import type { IdleClock, ListedJob } from '../../../integration/media/wait-for-jobs-idle';

const POLL_MS = 50;

/** Virtual clock: each sleep advances time by the requested ms, plus an extra jump on chosen sleeps (a host suspend). */
function fakeClock(jumpAfterSleep: Record<number, number> = {}): IdleClock & { sleeps: () => number } {
  let t = 1_000_000;
  let sleeps = 0;
  return {
    now: () => t,
    sleep: async (ms) => {
      sleeps += 1;
      t += ms + (jumpAfterSleep[sleeps] ?? 0);
    },
    sleeps: () => sleeps,
  };
}

/** A runner whose list() shows the given snapshots one per call, then stays empty. */
function listing(...snapshots: ListedJob[][]): () => ListedJob[] {
  let call = 0;
  return () => snapshots[call++] ?? [];
}

describe('waitForJobsIdle', () => {
  it('test_waitForJobsIdle_clock_jumps_200s_between_polls_while_job_healthy_resolves', async () => {
    // Arrange: one job listed for 3 polls then done; the host "sleeps" 200 s after the first poll interval
    const job: ListedJob = { kind: 'proxy', ratio: 0.5 };
    const clock = fakeClock({ 1: 200_000 });
    // Act + Assert
    await expect(waitForJobsIdle(listing([job], [job], [job]), 110_000, clock)).resolves.toBeUndefined();
  });

  it('test_waitForJobsIdle_job_never_finishes_throws_after_budget_naming_job_kinds', async () => {
    // Arrange: two jobs that stay listed forever, budget of 1 s of virtual time
    const jobs: ListedJob[] = [{ kind: 'proxy', ratio: 0.55 }, { kind: 'waveform', ratio: 0 }];
    const clock = fakeClock();
    // Act
    const run = waitForJobsIdle(() => jobs, 1_000, clock);
    // Assert: the message carries kinds and progress only
    await expect(run).rejects.toThrow('jobs did not finish in time');
    await expect(waitForJobsIdle(() => jobs, 1_000, fakeClock())).rejects.toThrow(/proxy 55%.*waveform 0%/);
  });

  it('test_waitForJobsIdle_stuck_job_after_a_suspend_still_throws_once_budget_is_spent', async () => {
    // Arrange: a suspend is forgiven, but the job stays listed afterwards
    const jobs: ListedJob[] = [{ kind: 'thumbnails', ratio: 0.1 }];
    const clock = fakeClock({ 3: 200_000 });
    // Act + Assert: budget is 1 s of awake time; 200 s of sleep must not extend it beyond that
    await expect(waitForJobsIdle(() => jobs, 1_000, clock)).rejects.toThrow(/thumbnails 10%/);
    expect(clock.sleeps()).toBeLessThanOrEqual(1_000 / POLL_MS + 2);
  });

  it('test_waitForJobsIdle_no_jobs_listed_resolves_without_sleeping', async () => {
    // Arrange
    const clock = fakeClock();
    // Act
    await waitForJobsIdle(() => [], 1_000, clock);
    // Assert
    expect(clock.sleeps()).toBe(0);
  });

  it('test_waitForJobsIdle_gap_just_under_5s_is_not_treated_as_suspend', async () => {
    // Arrange: a 4.9 s stall (e.g. a busy event loop) between polls must still count against the budget
    const jobs: ListedJob[] = [{ kind: 'proxy', ratio: 0.2 }];
    const clock = fakeClock({ 1: 4_900 });
    // Act + Assert: 1 s budget is blown by the stall, so it throws
    await expect(waitForJobsIdle(() => jobs, 1_000, clock)).rejects.toThrow(/proxy 20%/);
  });
});
