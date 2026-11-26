// What the job runner writes to the main log when a job fails after ffmpeg exited: the errno code, never the error text
// (cache paths under the home folder; re-review Low, audit R1 note).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { errorCode } from '../../../../src/main/jobs/error-code';
import { createRunnerHarness, spec } from './job-runner-harness';
import type { RunnerHarness } from './job-runner-harness';

let h: RunnerHarness;
beforeEach(() => void (h = createRunnerHarness()));
afterEach(() => h.cleanup());

describe('errorCode', () => {
  it('test_errorCode_returns_the_errno_code_else_the_error_name_else_unknown_and_never_the_message', () => {
    // Arrange + Act + Assert
    expect(errorCode(Object.assign(new Error('EACCES: permission denied, open /Users/u/x'), { code: 'EACCES' }))).toBe('EACCES');
    expect(errorCode(new TypeError('/Users/u/secret'))).toBe('TypeError');
    expect(errorCode('/Users/u/secret')).toBe('unknown');
    expect(errorCode(undefined)).toBe('unknown');
  });
});

describe('errorCode shape', () => {
  it('test_errorCode_a_code_that_is_not_errno_shaped_falls_back_to_the_error_name', () => {
    // Arrange: a thrown object can carry any string as `code`, including a path (review 261115, same hole as errnoCode)
    const err = Object.assign(new TypeError('boom'), { code: '/Users/x/a.mp4' });
    // Act + Assert
    expect(errorCode(err)).toBe('TypeError');
    expect(errorCode(Object.assign(new Error('x'), { code: 'ERR_FS_EISDIR' }))).toBe('ERR_FS_EISDIR');
  });

  it('test_errorCode_an_error_without_a_name_or_code_is_unknown', () => {
    // Arrange
    const err = Object.assign(new Error('x'), { name: '', code: 'not a code' });
    // Act + Assert
    expect(errorCode(err)).toBe('unknown');
  });
});

describe('jobRunner logging', () => {
  it('test_jobRunner_post_processing_failure_logs_the_errno_code_and_no_path', async () => {
    // Arrange: ffmpeg succeeds, the job's own onSuccess fails with a message that names a cache path
    const runner = h.makeRunner();
    const id = runner.enqueue(
      spec({
        args: ['--mode=ok'],
        onSuccess: () => Promise.reject(Object.assign(new Error("EACCES: permission denied, open '/Users/u/Library/Caches/BETO/proxies/k/p.mp4'"), { code: 'EACCES' })),
      }),
    );
    // Act
    await h.settled(id);
    // Assert
    const entry = h.logs.find((l) => l.msg.includes('post-processing failed'));
    expect(entry?.meta).toMatchObject({ code: 'EACCES' });
    expect(JSON.stringify(h.logs)).not.toMatch(/\/Users|Library|permission denied/);
    expect(h.failedOf(id)?.error.code).toBe('INTERNAL');
  });
});
