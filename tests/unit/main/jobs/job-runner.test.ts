import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcEvents } from '@shared/ipc-contract';
import type { JobRunner } from '../../../../src/main/jobs/job-runner';
import { livePids } from '../../../../src/main/ffmpeg/spawn-ffmpeg';
import { createRunnerHarness, isAlive, spec } from './job-runner-harness';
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
const makeRunner = (extra: { maxDerivedConcurrent?: number } = {}): JobRunner => h.makeRunner(extra);
const failedOf = (id: string) => h.failedOf(id);
const settled = (id: string) => h.settled(id);

describe('jobRunner', () => {
  it('test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted', async () => {
    // Arrange: the fake ignores SIGTERM and has created its .part file
    const part = join(h.work, 'out.part.mp4');
    const id = runner.enqueue(spec({ args: ['--mode=hang-ignore-term', `--part=${part}`], partPath: part, outputPath: join(h.work, 'out.mp4') }));
    // The first progress waits on the fake's Node start-up, which takes seconds on a CPU-starved box (cold run, parallel workers): wait longer than waitFor's 1 s default. The timed part starts after it.
    await vi.waitFor(() => expect(h.events.some((e) => e.name === 'progress')).toBe(true), { timeout: 10_000 });
    const [pid] = livePids();
    // Act
    const started = Date.now();
    expect(runner.cancel(id)).toEqual({ ok: true, data: {} });
    await settled(id);
    // Assert
    expect(Date.now() - started).toBeLessThan(2500);
    expect(failedOf(id)?.error.code).toBe('JOB_CANCELLED');
    expect(existsSync(part)).toBe(false);
    expect(pid !== undefined && isAlive(pid)).toBe(false);
    expect(runner.list()).toEqual([]);
  }, 20_000);

  it('test_jobRunner_asks_ffmpeg_for_progress_on_stdout_and_reports_it', async () => {
    // Arrange: regression. Without `-progress pipe:1` real ffmpeg prints nothing parseable, the 60 s watchdog then kills every long job
    const id = runner.enqueue(spec({ args: ['--mode=needs-progress'], durationUs: 2_000_000 }));
    // Act
    await settled(id);
    // Assert
    expect(failedOf(id)).toBeUndefined();
    const progress = h.events.filter((e) => e.name === 'progress').map((e) => e.payload as IpcEvents['job:progress']);
    expect(progress.map((p) => p.ratio)).toEqual([0.25, 0.5]);
    expect(h.events.at(-1)?.name).toBe('done');
  });

  it('test_jobRunner_signal_exit_reports_FFMPEG_CRASHED', async () => {
    // Arrange + Act
    const id = runner.enqueue(spec({ args: ['--mode=die-signal'] }));
    await settled(id);
    // Assert
    expect(failedOf(id)?.error).toMatchObject({ code: 'FFMPEG_CRASHED', retryable: true, details: { reason: 'unknown' } });
  });

  it('test_jobRunner_nonzero_exit_error_has_reason_no_stderr_log_has_20_redacted_lines', async () => {
    // Arrange
    const id = runner.enqueue(spec({ args: ['--mode=fail-exit', '--exit=3'] }));
    // Act
    await settled(id);
    // Assert: the renderer-facing error carries a fixed reason only
    const error = failedOf(id)?.error;
    expect(error).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', retryable: true, details: { reason: 'filter-graph-error' } });
    expect(JSON.stringify(error)).not.toMatch(/SECRET|\/Users|noise/);
    // Assert: the log has the exit code, the reason and exactly 20 redacted lines
    const entry = h.logs.find((l) => l.msg.includes('exited with a non-zero code'));
    const tail = entry?.meta?.stderrTail as string[];
    expect(entry?.meta).toMatchObject({ exitCode: 3, reason: 'filter-graph-error', kind: 'proxy' });
    expect(tail).toHaveLength(20);
    expect(tail.join('\n')).not.toMatch(/SECRET_LINE_1|\/Users/);
  });

  it('test_jobRunner_progress_emitted_at_least_every_1s', async () => {
    // Arrange: the fake reports every 300 ms for 2.4 s
    const id = runner.enqueue(spec({ args: ['--mode=ok', '--every=300', '--ms=2400'], durationUs: 2_400_000 }));
    // Act
    await settled(id);
    // Assert
    const times = h.events.filter((e) => e.name === 'progress').map((e) => e.at);
    const gaps = times.slice(1).map((t, i) => t - (times[i] ?? t));
    expect(times.length).toBeGreaterThanOrEqual(6);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1000);
    const last = h.events.filter((e) => e.name === 'progress').at(-1)?.payload as IpcEvents['job:progress'];
    expect(last.ratio).toBeGreaterThan(0.9);
    expect(h.events.at(-1)?.name).toBe('done');
  });

  it('test_jobRunner_export_kind_runs_before_queued_proxy', async () => {
    // Arrange: one derived slot. A holds it, B queues, then the export arrives
    runner = makeRunner({ maxDerivedConcurrent: 1 });
    const a = runner.enqueue(spec({ args: ['--mode=ok', '--every=200', '--ms=1200'] }));
    const b = runner.enqueue(spec({ args: ['--mode=ok'] }));
    const e = runner.enqueue(spec({ kind: 'export', args: ['--mode=ok'] }));
    // Act
    await Promise.all([settled(a), settled(b), settled(e)]);
    // Assert: the export finished while A still held the slot, B only ran after A
    const doneOrder = h.events.filter((x) => x.name === 'done').map((x) => (x.payload as { jobId: string }).jobId);
    expect(doneOrder).toEqual([e, a, b]);
  });

  it('test_jobRunner_runs_at_most_2_derived_jobs_at_once_by_default', async () => {
    // Arrange + Act: three derived jobs that never end on their own
    const ids = [1, 2, 3].map(() => runner.enqueue(spec({ args: ['--mode=hang-silent'] })));
    // Assert: two processes, the third waits in the queue and is listed with ratio 0
    expect(livePids()).toHaveLength(2);
    expect(runner.list()).toHaveLength(3);
    // Act: cancel one running job, the queued one takes its place
    runner.cancel(ids[0] as string);
    await settled(ids[0] as string);
    // Assert
    await vi.waitFor(() => expect(livePids()).toHaveLength(2));
  });

  it('test_jobRunner_cancel_unknown_job_returns_JOB_NOT_FOUND_and_queued_job_is_cancelled_without_spawn', async () => {
    // Arrange
    runner = makeRunner({ maxDerivedConcurrent: 1 });
    runner.enqueue(spec({ args: ['--mode=hang-silent'] }));
    const queued = runner.enqueue(spec({ args: ['--mode=ok'] }));
    // Act
    const unknown = runner.cancel('00000000-0000-4000-8000-00000000dead');
    const cancelled = runner.cancel(queued);
    await settled(queued);
    // Assert
    expect(unknown.ok).toBe(false);
    expect(!unknown.ok && unknown.error.code).toBe('JOB_NOT_FOUND');
    expect(cancelled.ok).toBe(true);
    expect(failedOf(queued)?.error.code).toBe('JOB_CANCELLED');
    expect(livePids()).toHaveLength(1);
  });

  it('test_jobRunner_success_renames_part_to_output_and_runs_onSuccess_result_into_job_done', async () => {
    // Arrange
    const part = join(h.work, 'p.part.mp4');
    const out = join(h.work, 'p.mp4');
    const tmp = join(h.work, 'tmp.pcm');
    writeFileSync(tmp, 'x');
    const onSuccess = vi.fn(async () => ({ outputPath: out }));
    // Act
    const id = runner.enqueue(spec({ args: ['--mode=ok', `--part=${part}`], partPath: part, outputPath: out, tempPaths: [tmp], onSuccess }));
    await settled(id);
    // Assert
    expect(h.events.at(-1)).toMatchObject({ name: 'done', payload: { jobId: id, result: { outputPath: out } } });
    expect(existsSync(out)).toBe(true);
    expect(existsSync(part)).toBe(false);
    expect(existsSync(tmp)).toBe(false);
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it.each([
    ['output_that_stopped_at_the_fs_cap_is_discarded_as_MEDIA_UNSUPPORTED', 100, false],
    ['output_below_the_fs_cap_is_published', 101, true],
  ])('test_jobRunner_%s', async (_name, capBytes, succeeds) => {
    // Arrange: audit S-03, ffmpeg exits 0 when -fs cuts the output short, so the runner must not publish that file
    const part = join(h.work, 'big.part.mp4');
    const out = join(h.work, 'big.mp4');
    const id = runner.enqueue(spec({ args: ['--mode=ok', '--writeLast=100', part], partPath: part, outputPath: out, outputCap: { path: part, bytes: capBytes } }));
    // Act
    await settled(id);
    // Assert
    expect(existsSync(out)).toBe(succeeds);
    expect(existsSync(part)).toBe(false);
    if (succeeds) expect(failedOf(id)).toBeUndefined();
    else expect(failedOf(id)?.error).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'invalid-data' } });
  });

  it('test_jobRunner_spawn_policy_violation_in_args_is_rejected_before_any_spawn', () => {
    // Arrange + Act + Assert: an input without whitelists never reaches child_process
    expect(() => runner.enqueue(spec({ args: ['-i', '/a.mp4'] }))).toThrow(/whitelist/);
    expect(() => runner.enqueue(spec({ args: ['-/filter_complex', '/x'] }))).toThrow(/file/);
    expect(livePids()).toEqual([]);
  });

  it('test_jobRunner_missing_binary_reports_FFMPEG_NOT_FOUND', async () => {
    // Arrange
    runner = h.makeRunner({ resolvePaths: () => ({ ok: false, error: { code: 'FFMPEG_NOT_FOUND', message: 'ffmpeg binary not found', retryable: false } }) });
    // Act
    const id = runner.enqueue(spec({ args: [] }));
    await settled(id);
    // Assert
    expect(failedOf(id)?.error.code).toBe('FFMPEG_NOT_FOUND');
  });
});
