// Time limits, queue limits and ordering of the job runner (security audit S-04/S-06, code review M2).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobRunner } from '../../../../src/main/jobs/job-runner';
import { livePids } from '../../../../src/main/ffmpeg/spawn-ffmpeg';
import { createRunnerHarness, spec } from './job-runner-harness';
import type { RunnerHarness } from './job-runner-harness';

let h: RunnerHarness;
let runner: JobRunner;

beforeEach(() => {
  h = createRunnerHarness();
  runner = h.makeRunner();
});
afterEach(async () => {
  vi.useRealTimers();
  await runner.cancelAll();
  h.cleanup();
});

describe('jobRunner limits', () => {
  it('test_jobRunner_no_progress_60s_reports_JOB_STALLED_with_reason_unknown', async () => {
    // Arrange: fake clock, a process that never reports progress but obeys SIGTERM
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const id = runner.enqueue(spec({ args: ['--mode=hang-silent'], durationUs: 5_000_000 }));
    // Act
    await vi.advanceTimersByTimeAsync(59_000);
    expect(h.failedOf(id)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_500);
    await h.settled(id);
    // Assert: the deliberate ruling, stalled is 'unknown' and only the wall clock is 'timeout'
    expect(h.failedOf(id)?.error).toMatchObject({ code: 'JOB_STALLED', retryable: true, details: { reason: 'unknown' } });
  });

  it('test_jobRunner_progress_updates_rearm_the_watchdog_so_a_long_job_is_not_killed', async () => {
    // Arrange: watchdog 3 s (the first progress waits on the fake's node start-up, which can take over 1.5 s on a CPU-starved box), the fake reports every 150 ms for 6.5 s (> 2 watchdog periods). Deleting the re-arm line in run-process.ts must turn this red
    runner = h.makeRunner({ watchdogMs: 3000 });
    // Act
    const id = runner.enqueue(spec({ args: ['--mode=ok', '--every=150', '--ms=6500'], durationUs: 6_500_000 }));
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)).toBeUndefined();
    expect(h.events.at(-1)?.name).toBe('done');
  }, 20_000);

  it('test_jobRunner_wall_clock_timeout_sigterm_then_sigkill_reports_JOB_STALLED_timeout', async () => {
    // Arrange: S-04, progress every 500 ms keeps the 60 s watchdog quiet, SIGTERM is ignored
    const part = join(h.work, 'slow.part.mp4');
    const id = runner.enqueue(spec({ args: ['--mode=hang-ignore-term', '--every=500', `--part=${part}`], timeoutMs: 1000, partPath: part, outputPath: join(h.work, 'slow.mp4') }));
    const started = Date.now();
    // Act
    await h.settled(id);
    // Assert: 1 s limit + 2 s grace, dead within 3.5 s
    expect(Date.now() - started).toBeLessThan(3500);
    expect(h.failedOf(id)?.error).toMatchObject({ code: 'JOB_STALLED', details: { reason: 'timeout' } });
    expect(livePids()).toEqual([]);
    expect(existsSync(part)).toBe(false);
  });

  it('test_jobRunner_queue_over_the_cap_is_refused_with_a_typed_error', () => {
    // Arrange: one derived slot, room for 3 waiting jobs
    runner = h.makeRunner({ maxDerivedConcurrent: 1, maxQueued: 3 });
    runner.enqueue(spec({ args: ['--mode=hang-silent'] }));
    for (let i = 0; i < 3; i++) runner.enqueue(spec({ args: ['--mode=hang-silent'] }));
    // Act + Assert: the 5th job (4th waiting) is refused, nothing was spawned for it
    expect(() => runner.enqueue(spec({ args: ['--mode=hang-silent'] }))).toThrow(/queue is full/);
    expect(runner.list()).toHaveLength(4);
    expect(livePids()).toHaveLength(1);
  });

  it('test_jobRunner_follow_up_thumbnails_run_before_queued_proxies_but_after_export', async () => {
    // Arrange: one derived slot. A holds it, proxy B queues, then a thumbnails job (the follow-up of a finished proxy) arrives
    runner = h.makeRunner({ maxDerivedConcurrent: 1 });
    const a = runner.enqueue(spec({ args: ['--mode=ok', '--every=200', '--ms=600'] }));
    const b = runner.enqueue(spec({ args: ['--mode=ok'] }));
    const t = runner.enqueue(spec({ kind: 'thumbnails', args: ['--mode=ok'] }));
    // Act
    await Promise.all([h.settled(a), h.settled(b), h.settled(t)]);
    // Assert: AC-010 thumbnails/waveform must not wait behind every queued proxy
    const doneOrder = h.events.filter((x) => x.name === 'done').map((x) => (x.payload as { jobId: string }).jobId);
    expect(doneOrder).toEqual([a, t, b]);
  });

  it('test_jobRunner_cancelAll_stops_running_and_queued_jobs_and_works_when_destructured', async () => {
    // Arrange: 2 running + 2 queued, then the method is detached from the object (as a quit handler would pass it)
    const { cancelAll } = runner;
    const ids = [1, 2, 3, 4].map(() => runner.enqueue(spec({ args: ['--mode=hang-silent'] })));
    expect(livePids()).toHaveLength(2);
    // Act
    await cancelAll();
    // Assert
    expect(runner.list()).toEqual([]);
    expect(livePids()).toEqual([]);
    expect(ids.map((id) => h.failedOf(id)?.error.code)).toEqual(['JOB_CANCELLED', 'JOB_CANCELLED', 'JOB_CANCELLED', 'JOB_CANCELLED']);
  });

  it('test_jobRunner_derived_job_started_without_room_fails_DISK_FULL_and_spawns_nothing', async () => {
    // Arrange: re-audit R1-03, the free space at enqueue time is a snapshot (500 queued jobs all pass the same figure); it is asked again at start
    const spawnLog = join(h.work, 'starts.log');
    const hasRoomFor = vi.fn((bytes: number) => Promise.resolve(bytes <= 500));
    runner = h.makeRunner({ hasRoomFor });
    // Act
    const refused = runner.enqueue(spec({ args: ['--mode=ok', `--log=${spawnLog}`], needsFreeBytes: 1000 }));
    await h.settled(refused);
    // Assert: nothing was started, and the typed error is the disk one
    expect(hasRoomFor).toHaveBeenCalledWith(1000);
    expect(h.failedOf(refused)?.error.code).toBe('DISK_FULL');
    expect(existsSync(spawnLog)).toBe(false);
    // Act: a job that fits still runs, and so does a job that asks nothing
    const fits = runner.enqueue(spec({ args: ['--mode=ok', `--log=${spawnLog}`], needsFreeBytes: 400 }));
    await h.settled(fits);
    // Assert
    expect(h.failedOf(fits)).toBeUndefined();
    expect(existsSync(spawnLog)).toBe(true);
  });

  it('test_jobRunner_room_check_that_rejects_lets_the_job_run_instead_of_failing_it', async () => {
    // Arrange: P04 re-review 2 L3. Fail-open on purpose: a disk query that cannot be answered must not stop the user's work
    const spawnLog = join(h.work, 'unanswered.log');
    const hasRoomFor = vi.fn(() => Promise.reject(new Error('statfs failed')));
    runner = h.makeRunner({ hasRoomFor });
    // Act
    const id = runner.enqueue(spec({ args: ['--mode=ok', `--log=${spawnLog}`], needsFreeBytes: 1000 }));
    await h.settled(id);
    // Assert: asked, then spawned and finished (not DISK_FULL, not a crash)
    expect(hasRoomFor).toHaveBeenCalledWith(1000);
    expect(h.failedOf(id)).toBeUndefined();
    expect(existsSync(spawnLog)).toBe(true);
  });

  it('test_jobRunner_enqueue_after_cancelAll_is_refused_so_a_follow_up_cannot_start_while_the_app_quits', async () => {
    // Arrange: re-review Low. Job A is past ffmpeg's exit and inside onSuccess (as derived-plan does before queueing the sprite) when cancelAll() snapshots
    const spawnLog = join(h.work, 'followups.log');
    let release = (): void => undefined;
    let insideOnSuccess = false;
    const gate = new Promise<void>((resolve) => void (release = resolve));
    const a = runner.enqueue(
      spec({
        args: ['--mode=ok'],
        onSuccess: async () => {
          insideOnSuccess = true;
          await gate;
          runner.enqueue(spec({ kind: 'thumbnails', args: ['--mode=hang-silent', `--log=${spawnLog}`] }));
          return {};
        },
      }),
    );
    // The fake's Node start-up can take seconds on a CPU-starved box: poll for the real state (process exited, onSuccess entered and parked on the gate) instead of a fixed sleep
    await vi.waitFor(() => expect(h.events.some((e) => e.name === 'progress')).toBe(true), { timeout: 10_000 });
    await vi.waitFor(() => expect(insideOnSuccess).toBe(true), { timeout: 10_000 });
    expect(livePids()).toEqual([]);
    // Act
    const closing = runner.cancelAll();
    release();
    await closing;
    await h.settled(a);
    // Assert: the follow-up was refused, no ffmpeg runs after cancelAll
    expect(existsSync(spawnLog)).toBe(false);
    expect(livePids()).toEqual([]);
    expect(() => runner.enqueue(spec({ args: ['--mode=ok'] }))).toThrow(/shutting down/);
  }, 30_000);
});
