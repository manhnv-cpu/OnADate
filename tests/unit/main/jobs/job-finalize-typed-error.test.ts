// An error that onSuccess throws on purpose with a code of its own (P08: EXPORT_OUTPUT_EXISTS `is-input`) reaches the renderer as it is.
import { describe, expect, it } from 'vitest';
import { appError, JobResultError } from '../../../../src/main/jobs/job-errors';
import { finalizeSuccess } from '../../../../src/main/jobs/job-finalize';
import type { JobSpec } from '../../../../src/main/jobs/job-types';

const log = { info: (): void => undefined, warn: (): void => undefined, error: (): void => undefined };
const specWith = (onSuccess: () => Promise<{ outputPath?: string }>): JobSpec => ({ kind: 'export', bin: 'ffmpeg', args: [], durationUs: 1, onSuccess });

describe('finalizeSuccess typed errors', () => {
  it('test_finalizeSuccess_onSuccess_throws_JobResultError_returns_its_AppError', async () => {
    // Arrange
    const typed = appError('EXPORT_OUTPUT_EXISTS', 'The output file is also an input of this project', 'is-input');
    const spec = specWith(async () => {
      throw new JobResultError(typed);
    });
    // Act
    const r = await finalizeSuccess(spec, log);
    // Assert
    expect(r.error).toEqual(typed);
    expect(r.error).toMatchObject({ code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } });
  });

  it('test_finalizeSuccess_onSuccess_throws_plain_error_still_INTERNAL', async () => {
    // Arrange
    const spec = specWith(async () => {
      throw new Error('boom /Users/secret');
    });
    // Act
    const r = await finalizeSuccess(spec, log);
    // Assert: regression, the fixed message is kept and nothing of the thrown text leaks
    expect(r.error).toMatchObject({ code: 'INTERNAL' });
    expect(JSON.stringify(r.error)).not.toContain('secret');
  });

  it('test_finalizeSuccess_onSuccess_throws_ENOSPC_still_DISK_FULL', async () => {
    // Arrange
    const spec = specWith(async () => {
      throw Object.assign(new Error('x'), { code: 'ENOSPC' });
    });
    // Act + Assert
    expect((await finalizeSuccess(spec, log)).error).toMatchObject({ code: 'DISK_FULL' });
  });
});
