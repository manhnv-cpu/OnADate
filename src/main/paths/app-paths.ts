// appPaths(): the layout resolved from the running Electron app. The pure part lives in app-paths-resolve.ts.
import { join } from 'node:path';
import { app } from 'electron';
import { resolveAppPaths } from './app-paths-resolve';
import type { AppPaths } from './app-paths-resolve';

export { resolveAppPaths };
export type { AppPaths };

export function appPaths(): AppPaths {
  return resolveAppPaths({
    userDataDir: app.getPath('userData'),
    cacheBaseDir: process.platform === 'darwin' ? join(app.getPath('home'), 'Library', 'Caches') : app.getPath('temp'),
    appName: app.getName(),
    isPackaged: app.isPackaged,
    env: process.env,
  });
}
