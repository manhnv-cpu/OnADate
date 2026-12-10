// media:import, media:ensureDerived, media:getDerived, media:stillFrame, cache:getUsage, cache:clear. (media:relink* belong to relink-ipc.ts.)
import { app } from 'electron';
import { ok } from '@shared/app-error';
import { wireCacheLimit } from '../cache/cache-limit-wiring';
import { configureCacheManager } from '../cache/cache-manager';
import { hasRunningJobsOrExport } from '../export/export-activity';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { registerHandler } from '../ipc/ipc-router';
import { installCancelOnQuit } from '../jobs/cancel-on-quit';
import { getJobRunner } from '../jobs/job-runner';
import { log } from '../logging/logger';
import { appPaths } from '../paths/app-paths';
import { getSettingsSnapshot, onSettingsChanged } from '../settings/settings-store';
import { registerMainTestHook } from '../test-hooks/main-test-hooks';
import { ensureDerivedAssets, getDerivedFiles } from './derived-service';
import { importMedia } from './media-import-service';
import { createStillFrameService } from './still-frame-service';

export function registerMediaIpc(): void {
  // The limit is AppSettings.cacheLimitBytes (default 20 GB, OQ-017), read live; wireCacheLimit trims at startup and on every change.
  const cache = configureCacheManager({ paths: appPaths(), limitBytes: () => getSettingsSnapshot().cacheLimitBytes, hasRunningJobs: () => hasRunningJobsOrExport(getJobRunner()), log });
  wireCacheLimit(cache, { onChanged: (listener) => onSettingsChanged(() => listener()) }, log);
  registerHandler('media:import', importMedia);
  registerHandler('media:ensureDerived', ensureDerivedAssets);
  registerHandler('media:getDerived', getDerivedFiles);
  const stills = createStillFrameService({
    binPath: () => {
      const paths = resolveFfmpegPaths();
      if (!paths.ok) throw new Error('ffmpeg not found');
      return paths.data.ffmpeg;
    },
  });
  registerHandler('media:stillFrame', (req) => stills.render(req));
  installCancelOnQuit(app, stills, log); // will-quit: a still frame decode must not outlive the app
  registerHandler('cache:getUsage', async () => ok(cache.usage()));
  registerHandler('cache:clear', ({ scope }) => cache.tryClear(scope));
  registerMainTestHook('cacheUsage', () => cache.usage());
  registerMainTestHook('stillFrameCount', () => stills.runs());
}
