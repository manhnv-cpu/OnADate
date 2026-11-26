// export:start, and the pieces that live next to it: the power-save blocker, the quit guard and the e2e hooks.
import { readdirSync } from 'node:fs';
import { app, BrowserWindow, dialog, powerSaveBlocker } from 'electron';
import { registerHandler } from '../ipc/ipc-router';
import { getJobRunner } from '../jobs/job-runner';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { appPaths } from '../paths/app-paths';
import { getSettingsSnapshot } from '../settings/settings-store';
import { registerMainTestHook } from '../test-hooks/main-test-hooks';
import { getMainWindow } from '../window/main-window';
import { registerExportActivity } from './export-activity';
import { createCountingBlocker } from './export-power-blocker';
import { installExportQuitGuard } from './export-quit-guard';
import { createExportService } from './export-service';

export function registerExportIpc(): void {
  const blocker = createCountingBlocker(powerSaveBlocker);
  const exportTmp = appPaths().exportTmp;
  const service = createExportService({ runner: getJobRunner(), blocker, exportTmp, resolvePaths: resolveFfmpegPaths });
  registerExportActivity(service.hasRunningExport);
  registerHandler('export:start', (req) => service.start(req));
  registerMainTestHook('exportPowerBlocks', () => blocker.active());
  registerMainTestHook('exportTmpEntries', () => {
    try {
      return readdirSync(exportTmp);
    } catch {
      return [];
    }
  });
  installExportQuitGuard(app, {
    hasRunningExport: service.hasRunningExport,
    // `dialog` is read at call time so an e2e test can replace showMessageBox
    showMessageBox: (o) => {
      const win: BrowserWindow | null = getMainWindow();
      return win ? dialog.showMessageBox(win, o) : dialog.showMessageBox(o);
    },
    locale: () => getSettingsSnapshot().locale,
  });
}
