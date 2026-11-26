// Where BETO keeps its files (database/DATABASE_DESIGN.md "Dữ liệu cục bộ").
// BETO_USER_DATA_DIR / BETO_CACHE_DIR redirect them for tests, and only when the app is NOT packaged.
// Electron-free on purpose: unit tests import this file, and importing 'electron' can trigger a binary download.
import { isAbsolute, join } from 'node:path';

export interface AppPaths {
  userData: string;
  cache: string;
  autosave: string;
  logs: string;
  proxies: string;
  thumbs: string;
  waveforms: string;
  exportTmp: string;
}

export interface AppPathInputs {
  userDataDir: string;
  cacheBaseDir: string;
  appName: string;
  isPackaged: boolean;
  env: Record<string, string | undefined>;
}

export function resolveAppPaths(i: AppPathInputs): AppPaths {
  const override = (name: string): string | undefined => {
    const value = i.isPackaged ? undefined : i.env[name];
    return value && isAbsolute(value) ? value : undefined;
  };
  const userData = override('BETO_USER_DATA_DIR') ?? i.userDataDir;
  const cache = override('BETO_CACHE_DIR') ?? join(i.cacheBaseDir, i.appName);
  return {
    userData,
    cache,
    autosave: join(userData, 'autosave'),
    logs: join(userData, 'logs'),
    proxies: join(cache, 'proxies'),
    thumbs: join(cache, 'thumbs'),
    waveforms: join(cache, 'waveforms'),
    exportTmp: join(cache, 'export-tmp'),
  };
}
