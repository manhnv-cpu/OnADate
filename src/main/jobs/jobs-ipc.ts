// job:cancel, job:list and the ffmpeg job runner itself. Job events (job:progress/done/failed) go to the main window only (sendToRenderer).
import { app } from 'electron';
import { ok } from '@shared/app-error';
import { configureFfmpegPaths, resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { livePids, spawnCount } from '../ffmpeg/spawn-ffmpeg';
import { getCacheManager } from '../cache/cache-manager';
import { registerHandler } from '../ipc/ipc-router';
import { log } from '../logging/logger';
import { registerMainTestHook } from '../test-hooks/main-test-hooks';
import { sendToRenderer } from '../window/send-to-renderer';
import { installCancelOnQuit } from './cancel-on-quit';
import { configureJobRunner } from './job-runner';

export function registerJobsIpc(): void {
  configureFfmpegPaths({ isPackaged: app.isPackaged, resourcesPath: process.resourcesPath, appPath: app.getAppPath(), env: process.env });
  const runner = configureJobRunner({ resolvePaths: () => resolveFfmpegPaths(), emit: sendToRenderer, log, hasRoomFor: (bytes) => getCacheManager().hasRoomFor(bytes) });
  registerHandler('job:cancel', async ({ jobId }) => runner.cancel(jobId));
  registerHandler('job:list', async () => ok({ jobs: runner.list() }));
  registerMainTestHook('jobPids', () => livePids());
  registerMainTestHook('spawnCount', () => spawnCount());
  installCancelOnQuit(app, runner, log); // will-quit, not before-quit: a vetoed quit must not kill the jobs (review H1)
}
