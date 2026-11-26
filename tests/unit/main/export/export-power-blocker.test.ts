// The Mac must not suspend an export (T-041 option 1): `prevent-app-suspension` is held from enqueue until the job's onSettled, once.
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCountingBlocker, enqueueExportJob } from '../../../../src/main/export/export-power-blocker';
import type { PowerSaveBlockerLike } from '../../../../src/main/export/export-power-blocker';
import type { JobRunner, JobSpec } from '../../../../src/main/jobs/job-runner';
import { createRunnerHarness } from '../jobs/job-runner-harness';
import type { RunnerHarness } from '../jobs/job-runner-harness';

let h: RunnerHarness;
let runner: JobRunner;
beforeEach(() => {
  h = createRunnerHarness();
  runner = h.makeRunner();
});
afterEach(async () => {
  await runner.cancelAll();
  h.cleanup();
});

function fakeBlocker() {
  const start = vi.fn((_type: 'prevent-app-suspension') => 41);
  const stop = vi.fn((_id: number): unknown => undefined);
  return { start, stop } satisfies PowerSaveBlockerLike;
}
const exportSpec = (args: string[], over: Partial<JobSpec> = {}): JobSpec => ({ kind: 'export', bin: 'ffmpeg', args, durationUs: 2_000_000, ...over });
const stepsSpec = (steps: string[][]): JobSpec => ({ kind: 'export', bin: 'ffmpeg', args: [], steps: steps.map((a) => ({ args: a, durationUs: 1_000_000, weight: 1 })), durationUs: steps.length * 1_000_000 });

describe('exportPowerBlock', () => {
  it('test_exportPowerBlock_enqueue_starts_prevent_app_suspension_once', async () => {
    // Arrange
    const blocker = fakeBlocker();
    // Act
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=ok']));
    // Assert: started before the job ends, with the one allowed type
    expect(blocker.start).toHaveBeenCalledTimes(1);
    expect(blocker.start).toHaveBeenCalledWith('prevent-app-suspension');
    expect(blocker.stop).not.toHaveBeenCalled();
    await h.settled(id);
  }, 30_000);

  it('test_exportPowerBlock_job_done_released_once', async () => {
    // Arrange
    const blocker = fakeBlocker();
    // Act
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=ok']));
    await h.settled(id);
    // Assert
    expect(h.events.at(-1)?.name).toBe('done');
    expect(blocker.stop.mock.calls).toEqual([[41]]);
  }, 30_000);

  it('test_exportPowerBlock_job_cancelled_released_once', async () => {
    // Arrange: the fake ignores SIGTERM
    const blocker = fakeBlocker();
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=hang-ignore-term']));
    await vi.waitFor(() => expect(h.events.some((e) => e.name === 'progress')).toBe(true), { timeout: 10_000 });
    // Act
    runner.cancel(id);
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)?.error.code).toBe('JOB_CANCELLED');
    expect(blocker.stop.mock.calls).toEqual([[41]]);
  }, 30_000);

  it('test_exportPowerBlock_ffmpeg_exit_nonzero_released_once', async () => {
    // Arrange
    const blocker = fakeBlocker();
    // Act
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=fail-exit']));
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)?.error.code).toBe('FFMPEG_EXIT_NONZERO');
    expect(blocker.stop).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('test_exportPowerBlock_ffmpeg_killed_by_signal_released_once', async () => {
    // Arrange
    const blocker = fakeBlocker();
    // Act
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=die-signal']));
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)?.error.code).toBe('FFMPEG_CRASHED');
    expect(blocker.stop).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('test_exportPowerBlock_enqueue_throws_released_no_job', () => {
    // Arrange: `-/x` loads an option value from a file, the spawn policy refuses it at enqueue
    const blocker = fakeBlocker();
    // Act + Assert
    expect(() => enqueueExportJob(runner, blocker, exportSpec(['-/x']))).toThrow(/spawn policy/);
    expect(blocker.start).toHaveBeenCalledTimes(1);
    expect(blocker.stop.mock.calls).toEqual([[41]]);
    expect(runner.list()).toEqual([]);
  });

  it('test_exportPowerBlock_three_step_export_released_once_after_last_step', async () => {
    // Arrange: the last step runs ~1.5 s, so the first two are done while the job is still running
    const blocker = fakeBlocker();
    const log = join(h.work, 'starts.log');
    const id = enqueueExportJob(runner, blocker, stepsSpec([['--mode=ok', `--log=${log}`], ['--mode=ok', `--log=${log}`], ['--mode=ok', '--ms=1500', '--every=250']]));
    // Act + Assert: after 2 steps the blocker is still held
    await vi.waitFor(() => expect(h.events.some((e) => e.name === 'progress' && (e.payload as { ratio: number }).ratio > 0.68)).toBe(true), { timeout: 20_000 });
    expect(blocker.stop).not.toHaveBeenCalled();
    await h.settled(id);
    expect(h.events.at(-1)?.name).toBe('done');
    expect(blocker.stop.mock.calls).toEqual([[41]]);
  }, 60_000);

  it('test_exportPowerBlock_original_onSettled_runs_after_the_release_even_if_stop_throws', async () => {
    // Arrange
    const order: string[] = [];
    const blocker = { start: (): number => 3, stop: (): void => { order.push('stop'); throw new Error('already stopped'); } };
    // Act
    const id = enqueueExportJob(runner, blocker, exportSpec(['--mode=ok'], { onSettled: () => void order.push('onSettled') }));
    await h.settled(id);
    await vi.waitFor(() => expect(order).toEqual(['stop', 'onSettled']));
  }, 30_000);
});

describe('createCountingBlocker', () => {
  it('test_countingBlocker_active_follows_start_and_stop_and_ignores_unknown_stop', () => {
    // Arrange
    const inner = { start: vi.fn(() => 5), stop: vi.fn() };
    const blocker = createCountingBlocker(inner);
    // Act + Assert
    expect(blocker.active()).toBe(0);
    const id = blocker.start('prevent-app-suspension');
    expect(blocker.active()).toBe(1);
    blocker.stop(id + 1);
    expect(blocker.active()).toBe(1);
    blocker.stop(id);
    blocker.stop(id);
    expect(blocker.active()).toBe(0);
    expect(inner.stop).toHaveBeenCalledTimes(1); // only a blocker this adapter started is forwarded, and only once
  });
});
