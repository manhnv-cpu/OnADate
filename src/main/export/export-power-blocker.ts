// Holds Electron's `prevent-app-suspension` for the whole life of an export job (T-041, owner option 1): started at enqueue,
// stopped ONCE from the job's onSettled (the runner calls it once for done, failed, cancelled and killed jobs alike). One job
// runs every pass of the export, so the blocker spans all segments. A closed lid still sleeps; a crash is released by the OS.
import type { JobId } from '@shared/ipc-contract';
import type { JobRunner, JobSpec } from '../jobs/job-types';

/** The two methods of `electron.powerSaveBlocker` this file uses (injected: unit tests pass a fake). */
export interface PowerSaveBlockerLike {
  start(type: 'prevent-app-suspension'): number;
  stop(id: number): unknown;
}

export function enqueueExportJob(runner: JobRunner, blocker: PowerSaveBlockerLike, spec: JobSpec): JobId {
  const blockerId = blocker.start('prevent-app-suspension');
  let released = false;
  const release = (): void => {
    if (released) return;
    released = true;
    try {
      blocker.stop(blockerId);
    } catch {
      // already stopped or Electron shutting down: the original onSettled must still run
    }
  };
  try {
    return runner.enqueue({
      ...spec,
      onSettled: () => {
        release();
        spec.onSettled?.();
      },
    });
  } catch (err) {
    release(); // no job was created, so no onSettled will come
    throw err;
  }
}

/** Counts the blockers that are started and not yet stopped (test hook `exportPowerBlocks`). */
export function createCountingBlocker(inner: PowerSaveBlockerLike): PowerSaveBlockerLike & { active(): number } {
  const live = new Set<number>();
  return {
    start(type) {
      const id = inner.start(type);
      live.add(id);
      return id;
    },
    stop(id) {
      if (!live.delete(id)) return undefined;
      return inner.stop(id);
    },
    active: () => live.size,
  };
}
