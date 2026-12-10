// app:getInfo. The logic is in app-info-service.ts (Electron-free, unit tested); this file supplies Electron's facts.
import { join } from 'node:path';
import { app } from 'electron';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { registerHandler } from '../ipc/ipc-router';
import { createAppInfoService } from './app-info-service';

export function registerAppIpc(): void {
  const service = createAppInfoService({
    appVersion: app.getVersion(),
    licensesDir: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'licenses'),
    resolvePaths: () => resolveFfmpegPaths(),
    run: (binPath, args) => runProcess({ bin: 'ffmpeg', binPath, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: 256 * 1024 }).done,
  });
  registerHandler('app:getInfo', () => service.getInfo());
}
