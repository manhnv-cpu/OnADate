// What happens after ffmpeg exited 0: the size-cap check, the `.part` -> final rename and the job's own onSuccess. Any
// failure becomes a typed error for the renderer (code + fixed message + reason), details go to the main log.
import { rename, stat } from 'node:fs/promises';
import type { AppError } from '@shared/ipc-contract';
import { appError, JobResultError } from './job-errors';
import { errorCode } from './error-code';
import type { JobLogger } from './job-errors';
import type { JobSpec } from './job-types';

export async function finalizeSuccess(spec: JobSpec, log: JobLogger): Promise<{ error: AppError | null; outputPath: string | undefined }> {
  let outputPath = spec.outputPath;
  try {
    if (spec.outputCap && (await stat(spec.outputCap.path)).size >= spec.outputCap.bytes) {
      log.warn('job output reached its size cap and was discarded', { kind: spec.kind, capBytes: spec.outputCap.bytes });
      return { error: appError('MEDIA_UNSUPPORTED', 'This media produces more data than BETO allows', 'invalid-data'), outputPath };
    }
    if (spec.partPath && spec.outputPath) await rename(spec.partPath, spec.outputPath);
    if (spec.onSuccess) outputPath = (await spec.onSuccess()).outputPath ?? outputPath;
    return { error: null, outputPath };
  } catch (err) {
    if (err instanceof JobResultError) return { error: err.appError, outputPath }; // typed on purpose (P08), not a failure of the job runner
    log.error('job post-processing failed', { kind: spec.kind, code: errorCode(err) });
    return { error: (err as NodeJS.ErrnoException).code === 'ENOSPC' ? appError('DISK_FULL', 'The disk is full') : appError('INTERNAL', 'The job result could not be stored'), outputPath };
  }
}
