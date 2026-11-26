// Where the vendored ffmpeg/ffprobe live. Packaged: <Resources>/bin. Development: BETO_FFMPEG_DIR (ignored when packaged,
// like the other BETO_* overrides) or <repo>/vendor/ffmpeg/bin. Electron-free: the app passes its facts in at startup.
import { accessSync, constants } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';

export interface FfmpegPaths {
  ffmpeg: string;
  ffprobe: string;
}
export interface FfmpegPathContext {
  isPackaged: boolean;
  resourcesPath: string;
  appPath: string; // repo root in development
  env: Record<string, string | undefined>;
}

let context: FfmpegPathContext = { isPackaged: false, resourcesPath: '', appPath: process.cwd(), env: process.env };

/** Called once at startup (jobs-ipc.ts) and by tests. */
export function configureFfmpegPaths(c: FfmpegPathContext): void {
  context = c;
}

export function ffmpegBinDir(c: FfmpegPathContext): string {
  if (c.isPackaged) return join(c.resourcesPath, 'bin');
  const override = c.env.BETO_FFMPEG_DIR;
  return override && isAbsolute(override) ? override : join(c.appPath, 'vendor', 'ffmpeg', 'bin');
}

export function resolveFfmpegPaths(c: FfmpegPathContext = context): Result<FfmpegPaths> {
  const dir = ffmpegBinDir(c);
  const paths = { ffmpeg: join(dir, 'ffmpeg'), ffprobe: join(dir, 'ffprobe') };
  try {
    accessSync(paths.ffmpeg, constants.X_OK);
    accessSync(paths.ffprobe, constants.X_OK);
  } catch {
    return fail('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable');
  }
  return ok(paths);
}
