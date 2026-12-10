// app:getInfo logic (AC-034): the app's own facts plus what the vendored ffmpeg says about itself. Electron-free: the
// caller passes the version, the licence folder, the path resolver and the process runner (unit tests pass fakes).
import { fail, ok } from '@shared/app-error';
import { IPC_CONTRACT_VERSION } from '@shared/ipc-contract';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import type { FfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import type { ProcessOutcome } from '../ffmpeg/run-process';

export type AppInfo = IpcChannels['app:getInfo']['res'];
export interface AppInfoDeps {
  appVersion: string;
  licensesDir: string;
  resolvePaths: () => Result<FfmpegPaths>;
  run: (binPath: string, args: string[]) => Promise<ProcessOutcome>;
}

const NOT_FOUND = 'The bundled ffmpeg did not report its version';
const BUILDCONF_FAILED = 'The bundled ffmpeg did not report its build configuration';

/** `ffmpeg version 9.0.2 Copyright ...` -> `9.0.2`; null when no such line. */
export function parseFfmpegVersion(stdout: string): string | null {
  return /^ffmpeg version (\S+)/m.exec(stdout)?.[1] ?? null;
}

export function createAppInfoService(d: AppInfoDeps): { getInfo(): Promise<Result<AppInfo>> } {
  return {
    async getInfo() {
      const paths = d.resolvePaths();
      if (!paths.ok) return paths;
      const version = await d.run(paths.data.ffmpeg, ['-version']);
      if (version.kind !== 'ok') return fail('FFMPEG_NOT_FOUND', NOT_FOUND, { reason: version.kind });
      const ffmpegVersion = parseFfmpegVersion(version.stdout);
      if (ffmpegVersion === null) return fail('FFMPEG_NOT_FOUND', NOT_FOUND, { reason: 'unparsable' });
      const buildconf = await d.run(paths.data.ffmpeg, ['-buildconf']);
      if (buildconf.kind !== 'ok') return fail('FFMPEG_NOT_FOUND', BUILDCONF_FAILED, { reason: buildconf.kind });
      return ok({ appVersion: d.appVersion, ipcContractVersion: IPC_CONTRACT_VERSION, ffmpegVersion, ffmpegBuildconf: buildconf.stdout.trim(), licensesDir: d.licensesDir });
    },
  };
}
