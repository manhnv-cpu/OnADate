// The never-shown window of `beto-cli render` (T-109, plan D-b): text overlays and subtitle cues are drawn by the app's own rasterizer, which needs a
// renderer (canvas + the bundled fonts). The window is created only for a project that needs pictures, is built like the main window (own session,
// sandbox, contextIsolation, strict CSP) but with its own one-call preload, and is destroyed as soon as the pictures are back. It is never
// shown. The two IPC channels exist only while it runs, outside the app's router; only that window, on the raster page, can use them.
import { join } from 'node:path';
import { BrowserWindow, ipcMain, protocol } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import type { ExportRequest } from '@shared/ipc-contract';
import type { ExportPresetId, ProjectV1 } from '@shared/project/project-types';
import { requiredRasterIds } from '@shared/text-overlay/overlay-spans';
import { APP_ORIGIN } from '../security/app-origin';
import { denyAllPermissions, installWebContentsHardening } from '../security/web-contents-hardening';
import { appSchemeRegistration, registerAppProtocolHandler, rendererDir } from '../window/app-protocol';
import { betoSession } from '../window/beto-session';
import { CLI_RASTER_CHANNEL, CLI_RASTER_PAGE_PATH } from '../../renderer/cli-raster/cli-raster-contract';
import { isCliRasterSender, parseCliRasterResult } from './cli-raster-result';

const BASE_TIMEOUT_MS = 30_000;
const PER_PICTURE_MS = 50;
const MAX_TIMEOUT_MS = 300_000;

let windowsCreated = 0;
let everShown = false;
let ready = false;

/** For the `__TEST_HOOKS__` diagnostic line: how many windows this process made, and whether any of them was ever shown. */
export const cliRasterDiag = (): { windowsCreated: number; everShown: boolean } => ({ windowsCreated, everShown });

/** Before `ready`, once, at module load of cli-main: the app:// scheme (the page is served like the app's own) and the navigation hardening. No window yet. */
export function declareCliRasterScheme(): void {
  protocol.registerSchemesAsPrivileged([appSchemeRegistration()]);
  installWebContentsHardening({}); // only app://beto may be navigated to; the dev-server origin is never trusted by the CLI
}

/** After `ready`, once: the handler that serves out/renderer on the beto session, and "no permission is ever granted". */
function prepare(): void {
  if (ready) return;
  ready = true;
  registerAppProtocolHandler(rendererDir());
  denyAllPermissions();
}

const senderOf = (event: IpcMainInvokeEvent, windowId: number) => ({
  senderId: event.sender.id,
  windowId,
  frameUrl: event.senderFrame && event.senderFrame.parent === null ? event.senderFrame.url : undefined, // the main frame only
});

export function rasterizeInHiddenWindow(project: ProjectV1, presetId: ExportPresetId, burn: boolean): Promise<ExportRequest['rasters']> {
  prepare();
  const expected = requiredRasterIds(project, burn).length;
  const win = new BrowserWindow({
    show: false, // never shown: no show() call exists in this file
    paintWhenInitiallyHidden: true, // a hidden page still lays out and loads its fonts
    width: 1280,
    height: 720,
    webPreferences: {
      session: betoSession(),
      preload: join(__dirname, '../preload/cli-raster.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  windowsCreated += 1;
  win.on('show', () => void (everShown = true)); // proof for the golden test; nothing in this file causes it
  const windowId = win.webContents.id;

  return new Promise<ExportRequest['rasters']>((resolve, reject) => {
    const timer = setTimeout(() => failWith('RASTER_TIMEOUT'), Math.min(MAX_TIMEOUT_MS, BASE_TIMEOUT_MS + expected * PER_PICTURE_MS));
    const end = (settle: () => void): void => {
      clearTimeout(timer);
      ipcMain.removeHandler(CLI_RASTER_CHANNEL.job);
      ipcMain.removeHandler(CLI_RASTER_CHANNEL.result);
      if (!win.isDestroyed()) win.destroy();
      settle();
    };
    const failWith = (word: string): void => end(() => reject(new Error(word)));
    ipcMain.handle(CLI_RASTER_CHANNEL.job, (event) => {
      if (!isCliRasterSender(senderOf(event, windowId))) throw new Error('untrusted sender');
      return { project, presetId, burn };
    });
    ipcMain.handle(CLI_RASTER_CHANNEL.result, (event, value: unknown) => {
      if (!isCliRasterSender(senderOf(event, windowId))) throw new Error('untrusted sender');
      const result = parseCliRasterResult(value, expected);
      if (result.ok) end(() => resolve(result.rasters));
      else failWith(result.reason);
    });
    win.webContents.on('render-process-gone', () => failWith('RASTER_PAGE_CRASHED'));
    win.loadURL(`${APP_ORIGIN}${CLI_RASTER_PAGE_PATH}`).catch(() => failWith('RASTER_LOAD_FAILED'));
  });
}
