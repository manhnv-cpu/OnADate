// A job with `steps`: several ffmpeg processes in sequence, one jobId, one terminal event, cleanup and cancel as for a single process.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcEvents } from '@shared/ipc-contract';
import type { JobRunner, JobSpec } from '../../../../src/main/jobs/job-runner';
import { createRunnerHarness } from './job-runner-harness';
import type { RunnerHarness } from './job-runner-harness';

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

const stepSpec = (steps: string[][], over: Partial<JobSpec> = {}): JobSpec => ({
  kind: 'export',
  bin: 'ffmpeg',
  args: [],
  steps: steps.map((args) => ({ args, durationUs: 1_000_000, weight: 1 })),
  durationUs: steps.length * 1_000_000,
  ...over,
});
const logLines = (file: string): string[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);

describe('jobRunner steps', () => {
  it('test_jobRunner_steps_three_steps_one_jobId_one_done_event', async () => {
    // Arrange
    const log = join(h.work, 'starts.log');
    const id = runner.enqueue(stepSpec([['--mode=ok', `--log=${log}`, 's1'], ['--mode=ok', `--log=${log}`, 's2'], ['--mode=ok', `--log=${log}`, 's3']]));
    // Act
    await h.settled(id);
    // Assert
    expect(logLines(log)).toEqual(['s1', 's2', 's3']);
    const terminal = h.events.filter((e) => e.name !== 'progress');
    expect(terminal.map((e) => e.name)).toEqual(['done']);
    expect((terminal[0]?.payload as IpcEvents['job:done']).jobId).toBe(id);
    expect(new Set(h.events.map((e) => (e.payload as { jobId: string }).jobId))).toEqual(new Set([id]));
    expect(runner.list()).toEqual([]);
  }, 60_000);

  it('test_jobRunner_steps_progress_ratio_never_decreases_and_reaches_1', async () => {
    // Arrange
    const id = runner.enqueue(stepSpec([['--mode=ok', '--ms=600', '--every=200'], ['--mode=ok', '--ms=600', '--every=200']]));
    // Act
    await h.settled(id);
    // Assert
    const ratios = h.events.filter((e) => e.name === 'progress').map((e) => (e.payload as IpcEvents['job:progress']).ratio);
    expect(ratios.length).toBeGreaterThan(2);
    expect(ratios).toEqual([...ratios].sort((a, b) => a - b));
    expect(ratios.at(-1)).toBe(1);
  }, 60_000);

  it('test_jobRunner_steps_step2_fail_exit_FFMPEG_EXIT_NONZERO_step3_never_started', async () => {
    // Arrange
    const log = join(h.work, 'starts.log');
    const id = runner.enqueue(stepSpec([['--mode=ok', `--log=${log}`, 's1'], ['--mode=fail-exit', `--log=${log}`, 's2'], ['--mode=ok', `--log=${log}`, 's3']]));
    // Act
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)?.error).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'filter-graph-error' } });
    expect(logLines(log)).toEqual(['s1', 's2']);
  }, 60_000);

  it('test_jobRunner_steps_step2_die_signal_FFMPEG_CRASHED_tempPaths_and_part_deleted', async () => {
    // Arrange
    const temp = join(h.work, 'seg-0000.mp4');
    const part = join(h.work, 'out.part.mp4');
    writeFileSync(temp, 'segment');
    const id = runner.enqueue(stepSpec([['--mode=ok'], ['--mode=die-signal', `--part=${part}`]], { tempPaths: [temp], partPath: part }));
    // Act
    await h.settled(id);
    // Assert
    expect(h.failedOf(id)?.error).toMatchObject({ code: 'FFMPEG_CRASHED', details: { reason: 'unknown' } });
    expect(existsSync(temp)).toBe(false);
    expect(existsSync(part)).toBe(false);
  }, 60_000);

  it('test_jobRunner_steps_cancel_in_step2_JOB_CANCELLED_le_2500ms_step3_never_started', async () => {
    // Arrange: step 2 ignores SIGTERM, so only the 2 s SIGKILL escalation ends it
    const log = join(h.work, 'starts.log');
    const id = runner.enqueue(stepSpec([['--mode=ok', `--log=${log}`, 's1'], ['--mode=hang-ignore-term', `--log=${log}`, 's2'], ['--mode=ok', `--log=${log}`, 's3']]));
    await vi.waitFor(() => expect(logLines(log)).toEqual(['s1', 's2']), { timeout: 20_000 });
    await vi.waitFor(() => expect(h.events.some((e) => e.name === 'progress' && (e.payload as IpcEvents['job:progress']).ratio > 0.3)).toBe(true), { timeout: 10_000 });
    // Act
    const started = Date.now();
    expect(runner.cancel(id)).toEqual({ ok: true, data: {} });
    await h.settled(id);
    // Assert
    expect(Date.now() - started).toBeLessThan(2500);
    expect(h.failedOf(id)?.error.code).toBe('JOB_CANCELLED');
    expect(logLines(log)).toEqual(['s1', 's2']);
  }, 60_000);

  it('test_jobRunner_steps_onSettled_called_once', async () => {
    // Arrange
    const onSettled = vi.fn();
    const id = runner.enqueue(stepSpec([['--mode=ok'], ['--mode=ok']], { onSettled }));
    // Act
    await h.settled(id);
    await new Promise((r) => setTimeout(r, 100));
    // Assert
    expect(onSettled).toHaveBeenCalledTimes(1);
  }, 60_000);

  it('test_jobRunner_steps_enqueue_throws_on_bad_step_args_or_nonempty_args_or_empty_steps', () => {
    // Arrange + Act + Assert
    expect(() => runner.enqueue(stepSpec([['-i', '/x.mp4']]))).toThrow(/spawn policy/); // no whitelists on -i
    expect(() => runner.enqueue(stepSpec([['--mode=ok']], { args: ['--mode=ok'] }))).toThrow(/steps/);
    expect(() => runner.enqueue(stepSpec([]))).toThrow(/steps/);
    expect(() => runner.enqueue(stepSpec([['--mode=ok']], { bin: 'ffprobe' }))).toThrow(/steps/);
    expect(runner.list()).toEqual([]);
  });
});
