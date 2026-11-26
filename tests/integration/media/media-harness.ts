// Shared setup of the media integration tests: real ffmpeg/ffprobe (vendor/ffmpeg/bin), real fixtures, a throwaway cache,
// the real job runner and cache manager. Only the event sink (instead of the renderer window) is a stand-in.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { IpcEvents } from '@shared/ipc-contract';
import type { CacheManager } from '../../../src/main/cache/cache-manager';
import { resolveFfmpegPaths } from '../../../src/main/ffmpeg/ffmpeg-paths';
import { configureCacheManager } from '../../../src/main/cache/cache-manager';
import { configureJobRunner } from '../../../src/main/jobs/job-runner';
import type { JobRunner } from '../../../src/main/jobs/job-runner';
import { resolveAppPaths } from '../../../src/main/paths/app-paths-resolve';
import { allowAppDirectory, allowRead } from '../../../src/main/security/path-guard';
import { waitForJobsIdle } from './wait-for-jobs-idle';

export const FIXTURES = resolve(__dirname, '../../fixtures/media/generated');
export const fixture = (name: string): string => allowRead(join(FIXTURES, name));
export const VENDOR_BIN = resolve(__dirname, '../../../vendor/ffmpeg/bin');

export interface MediaHarness {
  dir: string;
  cache: CacheManager;
  runner: JobRunner;
  events: { name: string; payload: unknown }[];
  /** Granted copy of a fixture (or text) under a name of the test's choosing. */
  place(relative: string, source: string | Buffer): string;
  idle(timeoutMs?: number): Promise<void>;
  cleanup(): void;
}

export function setupMediaHarness(limitBytes = 20 * 1024 ** 3, options: { maxQueued?: number; freeBytes?: (dir: string) => Promise<number> } = {}): MediaHarness {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-media-it-')));
  const paths = resolveAppPaths({ userDataDir: join(dir, 'ud'), cacheBaseDir: dir, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(dir, 'cache') } });
  for (const d of [paths.proxies, paths.thumbs, paths.waveforms, paths.exportTmp]) mkdirSync(d, { recursive: true });
  const events: MediaHarness['events'] = [];
  const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
  const runner = configureJobRunner({
    resolvePaths: resolveFfmpegPaths,
    emit: <E extends keyof IpcEvents>(name: E, payload: IpcEvents[E]) => void events.push({ name, payload }),
    log: quiet,
    maxQueued: options.maxQueued,
  });
  const cache = configureCacheManager({ paths, limitBytes: () => limitBytes, hasRunningJobs: () => runner.list().length > 0, freeBytes: options.freeBytes });
  for (const d of [paths.proxies, paths.thumbs, paths.waveforms]) allowAppDirectory(d); // like index.ts: derived folders are readable app directories
  return {
    dir,
    cache,
    runner,
    events,
    place(relative, source) {
      const target = join(dir, 'media', relative);
      mkdirSync(join(target, '..'), { recursive: true });
      if (typeof source === 'string') copyFileSync(join(FIXTURES, source), target);
      else writeFileSync(target, source);
      return allowRead(target);
    },
    idle: (timeoutMs = 110_000) => waitForJobsIdle(() => runner.list(), timeoutMs),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/** ffprobe a produced file the way a human would, for assertions. */
export function ffprobeJson(file: string, entries: string): { streams: Record<string, string | number>[]; format: Record<string, string> } {
  const out = execFileSync(join(VENDOR_BIN, 'ffprobe'), ['-v', 'error', '-show_entries', entries, '-of', 'json', file], { encoding: 'utf8' });
  return JSON.parse(out) as { streams: Record<string, string | number>[]; format: Record<string, string> };
}
