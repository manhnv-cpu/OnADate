// runProcess against the fake ffmpeg: arguments it adds, timer limits, cancel after exit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProcess } from '../../../../src/main/ffmpeg/run-process';
import { createRunnerHarness } from './job-runner-harness';
import type { RunnerHarness } from './job-runner-harness';

let h: RunnerHarness;
beforeEach(() => void (h = createRunnerHarness()));
afterEach(() => {
  vi.useRealTimers();
  h.cleanup();
});
const progress = { watchdogMs: 60_000, onUpdate: () => undefined };

describe('runProcess', () => {
  it('test_runProcess_ffmpeg_gets_loglevel_error_before_progress_flags', async () => {
    // Arrange: S-02, at the default log level ffmpeg prints the input's metadata block (title, comment, GPS) to stderr
    const out = join(h.work, 'argv.json');
    // Act
    const outcome = await runProcess({ bin: 'ffmpeg', binPath: h.bin.ffmpeg, args: [`--argvOut=${out}`], timeoutMs: 10_000, progress }).done;
    // Assert
    const argv = JSON.parse(readFileSync(out, 'utf8')) as string[];
    expect(outcome.kind).toBe('ok');
    const at = argv.indexOf('-v');
    expect(argv.slice(at, at + 2)).toEqual(['-v', 'error']);
    expect(argv).toEqual(expect.arrayContaining(['-progress', 'pipe:1', '-nostats']));
  });

  it('test_runProcess_timeout_above_the_settimeout_limit_does_not_fire_at_once', async () => {
    // Arrange: 4e15 ms overflows setTimeout (Node clamps it to 1 ms and the job would die immediately)
    const run = runProcess({ bin: 'ffmpeg', binPath: h.bin.ffmpeg, args: ['--mode=hang-silent'], timeoutMs: 4e15, progress });
    // Act
    const early = await Promise.race([run.done, new Promise<'still-running'>((r) => setTimeout(() => r('still-running'), 400))]);
    run.cancel();
    // Assert
    expect(early).toBe('still-running');
    expect(await run.done).toEqual({ kind: 'cancelled' });
  });

  it('test_runProcess_cancel_after_the_process_ended_arms_no_kill_timer', async () => {
    // Arrange
    const run = runProcess({ bin: 'ffmpeg', binPath: h.bin.ffmpeg, args: ['--mode=ok'], timeoutMs: 10_000, progress });
    await run.done;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Act
    run.cancel();
    // Assert
    expect(vi.getTimerCount()).toBe(0);
  });
});
