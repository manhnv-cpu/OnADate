import { mkdirSync } from 'node:fs';
import { app, BrowserWindow, protocol } from 'electron';
import { sweepExportTmp } from './export/export-tmp-sweep';
import { registerAllHandlers } from './ipc/register-all-handlers';
import { errorCode } from './jobs/error-code';
import { initLogger, log } from './logging/logger';
import { mediaSchemeRegistration, registerMediaProtocolHandler } from './media/media-protocol';
import { appPaths } from './paths/app-paths';
import { allowAppDirectory, resolveAllowed } from './security/path-guard';
import { blockedStartupSwitches, switchNames } from './security/startup-switch-guard';
import { denyAllPermissions, installWebContentsHardening } from './security/web-contents-hardening';
import { registerMainTestHook } from './test-hooks/main-test-hooks';
import { appSchemeRegistration, registerAppProtocolHandler, rendererDir } from './window/app-protocol';
import { createMainWindow, trustedOrigins } from './window/create-main-window';

// Audit S-02/R-01: first statement, synchronous, before setName/whenReady. app.exit, not app.quit: before-quit can veto a quit.
// app.exit is async: the rest of this module still runs, so 'activate' and 'ready' check startupRefused and do nothing.
const blockedSwitches = blockedStartupSwitches(app.isPackaged, process.argv.slice(1));
const startupRefused = blockedSwitches.length > 0;
if (startupRefused) {
  try {
    process.stderr.write(`BETO refused command-line switches: ${switchNames(blockedSwitches).join(' ')}\n`);
  } finally {
    app.exit(1); // fail closed even when stderr throws (review L2)
  }
}

app.setName('BETO');
// BETO_USER_DATA_DIR is honoured only when not packaged (see app-paths.ts); apply it before anything reads userData.
const paths = appPaths();
app.setPath('userData', paths.userData);

// Privileged schemes must be declared once, before 'ready': the renderer origin (app://) and the media scheme.
protocol.registerSchemesAsPrivileged([appSchemeRegistration(), mediaSchemeRegistration()]);
installWebContentsHardening(trustedOrigins());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (startupRefused) return;
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
process.on('unhandledRejection', (reason) => log.error('unhandled rejection', { code: errorCode(reason) }));
process.on('uncaughtException', (err) => log.error('uncaught exception', { code: errorCode(err) }));

void app.whenReady().then(async () => {
  if (startupRefused) return;
  for (const dir of [paths.userData, paths.logs, paths.autosave, paths.cache, paths.proxies, paths.thumbs, paths.waveforms, paths.exportTmp]) {
    mkdirSync(dir, { recursive: true });
  }
  initLogger(paths.logs);
  log.info('BETO starting', { version: app.getVersion(), packaged: app.isPackaged });
  // Renderer paths may READ the derived caches only. userData (Chromium state, settings, logs, recent list), autosave and
  // export-tmp are main-owned and never addressable by a renderer-supplied path.
  for (const dir of [paths.proxies, paths.thumbs, paths.waveforms]) allowAppDirectory(dir);
  // Before any handler exists no export can run: whatever is in export-tmp is the leftover of a crash (audit S-04).
  const swept = await sweepExportTmp(paths.exportTmp, { log });
  if (swept > 0) log.info('export temp leftovers removed', { count: swept });
  denyAllPermissions();
  registerAllHandlers();
  registerAppProtocolHandler(rendererDir());
  registerMediaProtocolHandler();
  registerMainTestHook('appPaths', () => paths);
  registerMainTestHook('resolveAllowed', (p, mode) => resolveAllowed(String(p), mode === 'write' ? 'write' : 'read'));
  createMainWindow();
});
