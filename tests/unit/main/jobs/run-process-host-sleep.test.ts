// T-041: a process must survive the host (Mac) sleeping. A fake clock models what Node does on this Mac: time counts the
// sleep, so after wake every overdue timer fires at once, in expiry order. The children are the real fake-ffmpeg binary.
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProcess } from '../../../../src/main/ffmpeg/run-process';
import type { ProcessOutcome, RunningProcess } from '../../../../src/main/ffmpeg/run-process';
import { startLimitTimers } from '../../../../src/main/ffmpeg/suspend-aware-timers';
import { FakeClock } from './fake-suspend-clock';
import { createRunnerHarness } from './job-runner-harness';
import type { RunnerHarness } from './job-runner-harness';

let h: RunnerHarness;
let clock: FakeClock;
let runs: RunningProcess[];
beforeEach(() => {
  h = createRunnerHarness();
  clock = new FakeClock();
  runs = [];
});
afterEach(async () => {
  vi.useRealTimers();
  for (const r of runs) r.cancel(); // a red test must not leave a silent child behind
  await Promise.all(runs.map((r) => r.done));
  h.cleanup();
});

const watchdogMs = 60_000;
function start(args: string[], extra: { timeoutMs?: number; bin?: 'ffmpeg' | 'ffprobe'; onUpdate?: () => void } = {}): RunningProcess {
  const bin = extra.bin ?? 'ffmpeg';
  const run = runProcess({
    bin,
    binPath: h.bin[bin],
    args,
    timeoutMs: extra.timeoutMs ?? 600_000,
    progress: bin === 'ffmpeg' ? { watchdogMs, onUpdate: extra.onUpdate ?? (() => undefined) } : undefined,
    clock,
  });
  runs.push(run);
  return run;
}
/** Starts a child that finishes by itself after ~600 ms real time and resolves once it has reported progress (it is running). */
async function startRunningChild(timeoutMs: number): Promise<RunningProcess> {
  let running!: () => void;
  const up = new Promise<void>((r) => (running = r));
  const run = start(['--mode=ok', '--every=600', '--ms=600'], { timeoutMs, onUpdate: running });
  await up;
  return run;
}
const stillRunningAfterRealDelay = async (run: RunningProcess): Promise<boolean> => (await Promise.race([run.done, delay(150).then(() => 'running' as const)])) === 'running';

describe('runProcess across a host sleep', () => {
  it('test_runProcess_timers_65s_overdue_after_host_sleep_outcome_ok', async () => {
    // Arrange: watchdog 60 s, healthy child
    const run = await startRunningChild(600_000);
    // Act: 65 s sleep, the 60 s watchdog is overdue on wake
    clock.sleep(65_000);
    // Assert
    expect(await run.done).toMatchObject({ kind: 'ok' });
  });

  it('test_runProcess_wall_clock_overdue_after_host_sleep_outcome_ok', async () => {
    // Arrange: 30 s wall-clock limit, the child is healthy
    const run = await startRunningChild(30_000);
    // Act: 65 s sleep, so the wall clock (30 s) AND the watchdog (60 s) are overdue; the wall clock would win today
    clock.sleep(65_000);
    // Assert
    expect(await run.done).toMatchObject({ kind: 'ok' });
  });

  it('test_runProcess_wall_clock_limit_is_pushed_later_by_the_sleep_length', async () => {
    // Arrange: ffprobe-style run (no watchdog), 30 s limit, silent child, 10 s awake
    const run = start(['--mode=hang-silent'], { bin: 'ffprobe', timeoutMs: 30_000 });
    clock.advance(10_000);
    // Act: 65 s sleep, then 19 s awake (29 s awake in total: still inside the limit)
    clock.sleep(65_000);
    clock.advance(19_000);
    const early = await stillRunningAfterRealDelay(run);
    clock.advance(2_000); // 31 s awake: over the limit
    // Assert
    expect(early).toBe(true);
    expect(await run.done).toEqual({ kind: 'timeout' });
  });

  it('test_runProcess_silent_child_after_host_sleep_is_stalled_a_full_watchdog_after_wake', async () => {
    // Arrange: a child that never reports progress, 10 s awake, then a 65 s sleep
    const run = start(['--mode=hang-silent']);
    clock.advance(10_000);
    clock.sleep(65_000);
    clock.advance(59_000); // Act: 59 s awake after the wake-up, then 2 more
    const early = await stillRunningAfterRealDelay(run);
    clock.advance(2_000);
    // Assert: the watchdog was re-armed to a full 60 s at wake, then it still fires
    expect(early).toBe(true);
    expect(await run.done).toEqual({ kind: 'stalled' });
  });
});
describe('runProcess awake', () => {
  it('test_runProcess_awake_child_without_progress_for_60s_outcome_stalled', async () => {
    // Arrange
    const run = start(['--mode=hang-silent']);
    // Act: 61 s pass awake, the heartbeat ticks every second and sees no gap
    clock.advance(61_000);
    // Assert
    expect(await run.done).toEqual({ kind: 'stalled' });
  });

  it('test_runProcess_awake_wall_clock_overrun_outcome_timeout', async () => {
    // Arrange: no watchdog (ffprobe), 30 s limit
    const run = start(['--mode=hang-silent'], { bin: 'ffprobe', timeoutMs: 30_000 });
    // Act
    clock.advance(31_000);
    // Assert
    expect(await run.done).toEqual({ kind: 'timeout' });
  });
});
describe('runProcess timers are released', () => {
  /** Runs a child to its end and reports how it ended and how many fake-clock timers were still armed afterwards. */
  const endAndCount = async (run: RunningProcess): Promise<{ outcome: ProcessOutcome; pending: number }> => ({ outcome: await run.done, pending: clock.pending() });

  it('test_runProcess_ok_close_leaves_no_timer_behind', async () => {
    // Arrange + Act
    const result = await endAndCount(start(['--mode=ok'], { timeoutMs: 30_000 }));
    // Assert: wall clock, watchdog and heartbeat are all cancelled
    expect(result).toMatchObject({ outcome: { kind: 'ok' }, pending: 0 });
  });

  it('test_runProcess_timeout_close_leaves_no_timer_behind', async () => {
    // Arrange
    const run = start(['--mode=hang-silent'], { timeoutMs: 30_000 });
    // Act
    clock.advance(31_000);
    // Assert: the kill-grace timer is cancelled too
    expect(await endAndCount(run)).toMatchObject({ outcome: { kind: 'timeout' }, pending: 0 });
  });

  it('test_runProcess_cancelled_close_leaves_no_timer_behind', async () => {
    // Arrange
    const run = start(['--mode=hang-silent'], { timeoutMs: 30_000 });
    // Act
    run.cancel();
    // Assert
    expect(await endAndCount(run)).toMatchObject({ outcome: { kind: 'cancelled' }, pending: 0 });
  });

  it('test_runProcess_spawn_error_leaves_no_timer_behind', async () => {
    // Arrange: a binary that does not exist, so the child emits 'error' (ENOENT) and never runs
    const run = runProcess({ bin: 'ffmpeg', binPath: join(h.work, 'no-such-ffmpeg'), args: [], timeoutMs: 30_000, progress: { watchdogMs, onUpdate: () => undefined }, clock });
    runs.push(run);
    // Act + Assert
    expect(await endAndCount(run)).toEqual({ outcome: { kind: 'spawn-error', errno: 'ENOENT' }, pending: 0 });
  });

  it('test_runProcess_default_clock_close_leaves_no_timer_behind', async () => {
    // Arrange: global timers faked BEFORE the run so every timer it arms is counted
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Act
    const run = runProcess({ bin: 'ffmpeg', binPath: h.bin.ffmpeg, args: ['--mode=ok'], timeoutMs: 10_000, progress: { watchdogMs, onUpdate: () => undefined } });
    const armed = vi.getTimerCount();
    await run.done;
    // Assert
    expect(armed).toBeGreaterThanOrEqual(3); // wall clock, watchdog, heartbeat
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('startLimitTimers on the real clock', () => {
  it('test_startLimitTimers_blocked_event_loop_overdue_watchdog_is_rearmed_before_it_fires', async () => {
    // Arrange: heartbeat 20 ms, suspend gap 200 ms, watchdog 500 ms
    const onStalled = vi.fn();
    const timers = startLimitTimers({ wallClockMs: 600_000, watchdogMs: 500, heartbeatMs: 20, suspendGapMs: 200, onWallClock: vi.fn(), onStalled });
    await delay(30);
    // Act: freeze the loop for 700 ms (what a host sleep does to timers): the 500 ms watchdog is overdue when the loop resumes
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700);
    await delay(100);
    timers.dispose();
    // Assert: the heartbeat ran first and cancelled the overdue watchdog (a fresh 500 ms had not elapsed yet)
    expect(onStalled).not.toHaveBeenCalled();
  });
});
