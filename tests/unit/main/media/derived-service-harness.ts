// Shared setup of the derived-service unit tests: the REAL cache manager and job runner, wired to the fake ffmpeg binary.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from 'vitest';
import { ok } from '@shared/app-error';
import type { IpcEvents } from '@shared/ipc-contract';
import type { MediaProbe } from '@shared/project/project-types';
import { configureCacheManager } from '../../../../src/main/cache/cache-manager';
import type { CacheManager } from '../../../../src/main/cache/cache-manager';
import { configureJobRunner } from '../../../../src/main/jobs/job-runner';
import type { JobRunner } from '../../../../src/main/jobs/job-runner';
import type { DerivedTarget } from '../../../../src/main/media/derived-service';
import { resolveAppPaths } from '../../../../src/main/paths/app-paths-resolve';
import type { AppPaths } from '../../../../src/main/paths/app-paths-resolve';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';

export const KEY = 'd'.repeat(64);
export const probe: MediaProbe = { durationUs: 10_000_000, width: 1920, height: 1080, fpsNum: 30, fpsDen: 1, isVfr: false, rotation: 0, videoCodec: 'h264', hasAudio: true, sampleRate: 48000, channels: 2 };
export const target = (over: Partial<DerivedTarget> = {}): DerivedTarget => ({ assetId: 'asset-1', path: '/media/in.mp4', key: KEY, kind: 'video', probe, fps: 30, ...over });

export interface SetupOptions {
  freeBytes?: (dir: string) => Promise<number>;
  maxQueued?: number;
  maxDerivedConcurrent?: number;
  hasRoomFor?: (bytes: number) => Promise<boolean>;
}
type FailedEvent = IpcEvents['job:failed'];

export function createDerivedHarness() {
  const state = { root: '', spawnLog: '', bin: undefined as FakeBin | undefined, runner: undefined as JobRunner | undefined, cache: undefined as CacheManager | undefined, paths: undefined as AppPaths | undefined };
  const failures: FailedEvent[] = [];
  return {
    get runner(): JobRunner {
      if (!state.runner) throw new Error('setup() first');
      return state.runner;
    },
    get cache(): CacheManager {
      if (!state.cache) throw new Error('setup() first');
      return state.cache;
    },
    get paths(): AppPaths {
      if (!state.paths) throw new Error('setup() first');
      return state.paths;
    },
    failures,
    begin(): void {
      state.root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-dsvc-')));
      state.spawnLog = join(state.root, 'spawned.log');
      failures.length = 0;
    },
    async end(): Promise<void> {
      await state.runner?.cancelAll();
      state.bin?.cleanup();
      rmSync(state.root, { recursive: true, force: true });
    },
    setup(fake: string[], extra: SetupOptions = {}): void {
      state.bin = makeFakeBin({ ffmpeg: [...fake, `--log=${state.spawnLog}`] });
      const paths = resolveAppPaths({ userDataDir: join(state.root, 'ud'), cacheBaseDir: state.root, appName: 'BETO', isPackaged: false, env: { BETO_CACHE_DIR: join(state.root, 'cache') } });
      state.paths = paths;
      for (const d of [paths.proxies, paths.thumbs, paths.waveforms, paths.exportTmp]) mkdirSync(d, { recursive: true });
      const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
      const bin = state.bin;
      const runner = configureJobRunner({
        resolvePaths: () => ok({ ffmpeg: bin.ffmpeg, ffprobe: bin.ffprobe }),
        emit: (name, payload) => void (name === 'job:failed' && failures.push(payload as FailedEvent)),
        log: quiet,
        maxQueued: extra.maxQueued,
        maxDerivedConcurrent: extra.maxDerivedConcurrent,
        hasRoomFor: extra.hasRoomFor,
      });
      state.runner = runner;
      state.cache = configureCacheManager({ paths, limitBytes: () => 1024 ** 3, hasRunningJobs: () => runner.list().length > 0, freeBytes: extra.freeBytes });
    },
    async idle(): Promise<void> {
      for (let i = 0; i < 400 && (state.runner?.list().length ?? 0) > 0; i++) await new Promise((r) => setTimeout(r, 25));
      expect(state.runner?.list()).toEqual([]);
    },
    spawned: (): string[] => (existsSync(state.spawnLog) ? readFileSync(state.spawnLog, 'utf8').split('\n').filter(Boolean) : []),
  };
}
