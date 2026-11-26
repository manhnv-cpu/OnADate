// settings:* and recent:* channels. Paths of the two files come from appPaths() only.
import { ok } from '@shared/app-error';
import { registerHandler } from '../ipc/ipc-router';
import { appPaths } from '../paths/app-paths';
import { mapIoError } from '../project/io-errors';
import { configureRecent, removeRecentResult } from './recent-projects';
import { configureSettings, readSettings, writeSettings } from './settings-store';

export function registerSettingsIpc(): void {
  const { userData } = appPaths();
  configureSettings(userData);
  const recent = configureRecent(userData);
  registerHandler('settings:get', async () => {
    try {
      return ok(await readSettings());
    } catch (err) {
      return mapIoError(err);
    }
  });
  registerHandler('settings:set', (patch) => writeSettings(patch));
  registerHandler('recent:list', async () => ok(await recent.list()));
  registerHandler('recent:remove', ({ path }) => removeRecentResult(recent, path));
}
