// "Is an export busy?" for the code that must not run beside one (cache:clear refuses to run while an export is busy). A job in the runner is not enough:
// between `mkdtemp` and `enqueue` the export owns a temp dir but the runner lists nothing yet (audit S-05).
import type { JobRunner } from '../jobs/job-types';

let exportBusy: () => boolean = () => false;

/** Called once by registerExportIpc with the export service's hasRunningExport. */
export function registerExportActivity(busy: () => boolean): void {
  exportBusy = busy;
}

/** What cache:clear asks: any job in the runner, or an export that has not reached the runner yet. */
export function hasRunningJobsOrExport(runner: Pick<JobRunner, 'list'>, busy: () => boolean = exportBusy): boolean {
  return runner.list().length > 0 || busy();
}
