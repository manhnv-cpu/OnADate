import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { log } from '../logging/logger';
import { APP_ENTRY_URL } from '../security/app-origin';
import { clearGrants } from '../security/path-guard';
import type { TrustedOrigins } from '../security/trusted-sender';
import { betoSession } from './beto-session';
import { setMainWindow } from './main-window';
import { rendererDevUrl } from './renderer-dev-url';
import { errorCode } from '../jobs/error-code';

export function trustedOrigins(): TrustedOrigins {
  return { devServerUrl: rendererDevUrl() };
}

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'BETO',
    backgroundColor: '#121110', // = --bg in src/renderer/app/tokens.css (shown before the page paints)
    webPreferences: {
      session: betoSession(), // the only session that resolves app:// and beto-media:// (audit P04 S-01)
      preload: join(__dirname, '../preload/index.js'),
      // AC-039 / NFR-011: the renderer is untrusted web content.
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  setMainWindow(win);
  win.on('closed', () => {
    // No project-close channel exists in IPC contract v1; closing the window ends every user grant (P03 also calls
    // clearGrants() when it closes a project).
    clearGrants();
    setMainWindow(null);
  });
  // Dev server only when unpackaged (rendererDevUrl); otherwise the privileged app:// scheme, never file://.
  win.loadURL(rendererDevUrl() ?? APP_ENTRY_URL).catch((err: unknown) => log.error('renderer failed to load', { code: errorCode(err) }));
  return win;
}
