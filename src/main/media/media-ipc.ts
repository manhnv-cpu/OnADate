// media:import, media:ensureDerived, media:getDerived, cache:getUsage, cache:clear. (media:relink* belong to relink-ipc.ts.)
import { ok } from '@shared/app-error';
import { wireCacheLimit } from '../cache/cache-limit-wiring';
import { configureCacheManager } from '../cache/cache-manager';
import { hasRunningJobsOrExport } from '../export/export-activity';
import { registerHandler } from '../ipc/ipc-router';
import { getJobRunner } from '../jobs/job-runner';
import { log } from '../logging/logger';
import { appPaths } from '../paths/app-paths';
import { getSettingsSnapshot, onSettingsChanged } from '../settings/settings-store';
import { registerMainTestHook } from '../test-hooks/main-test-hooks';
import { ensureDerivedAssets, getDerivedFiles } from './derived-service';
import { importMedia } from './media-import-service';

export function registerMediaIpc(): void {
  // The limit is AppSettings.cacheLimitBytes (default 20 GB, OQ-017), read live; wireCacheLimit trims at startup and on every change.
  const cache = configureCacheManager({ paths: appPaths(), limitBytes: () => getSettingsSnapshot().cacheLimitBytes, hasRunningJobs: () => hasRunningJobsOrExport(getJobRunner()), log });
  wireCacheLimit(cache, { onChanged: (listener) => onSettingsChanged(() => listener()) }, log);
  registerHandler('media:import', importMedia);
  registerHandler('media:ensureDerived', ensureDerivedAssets);
  registerHandler('media:getDerived', getDerivedFiles);
  registerHandler('cache:getUsage', async () => ok(cache.usage()));
  registerHandler('cache:clear', ({ scope }) => cache.tryClear(scope));
  registerMainTestHook('cacheUsage', () => cache.usage());
}
