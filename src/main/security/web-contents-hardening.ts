// Applied to every webContents ever created, not just the main window (AC-039): no new windows, no navigation away,
// no <webview>, no permission prompts. The renderer is untrusted; it only gets what the preload exposes.
import { app, session } from 'electron';
import { betoSession } from '../window/beto-session';
import { isTrustedUrl } from './trusted-sender';
import { urlLogFields } from './url-log-fields';
import type { TrustedOrigins } from './trusted-sender';
import { log } from '../logging/logger';

export function installWebContentsHardening(origins: TrustedOrigins): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      log.warn('blocked window.open', urlLogFields(url));
      return { action: 'deny' };
    });
    const blockForeignNavigation = (event: { url: string; preventDefault(): void }): void => {
      if (isTrustedUrl(event.url, origins)) return;
      log.warn('blocked navigation', urlLogFields(event.url));
      event.preventDefault();
    };
    contents.on('will-navigate', blockForeignNavigation);
    contents.on('will-redirect', blockForeignNavigation);
    contents.on('will-frame-navigate', blockForeignNavigation); // sub-frames too, not only the main frame
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}

/** Needs `app` to be ready. */
export function denyAllPermissions(): void {
  for (const ses of [session.defaultSession, betoSession()]) {
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
  }
}
