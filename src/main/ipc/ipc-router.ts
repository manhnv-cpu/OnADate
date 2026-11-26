// ipcMain binding of dispatchRequest: whitelist = channels declared in the contract; every call is sender-checked,
// schema-validated and wrapped so nothing throws across IPC.
import { ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { fail } from '@shared/app-error';
import type { ChannelName } from '@shared/ipc-contract';
import { dispatchRequest } from './ipc-dispatch';
import type { Handler } from './ipc-dispatch';
import { log } from '../logging/logger';
import { isTrustedIpcSender } from '../security/ipc-sender';
import { urlLogFields } from '../security/url-log-fields';
import { trustedOrigins } from '../window/create-main-window';
import { getMainWindow } from '../window/main-window';

const registered = new Set<ChannelName>();

export function registerHandler<C extends ChannelName>(c: C, h: Handler<C>): void {
  if (registered.has(c)) throw new Error(`IPC handler already registered for ${c}`);
  registered.add(c);
  ipcMain.handle(c, (event: IpcMainInvokeEvent, raw: unknown) => {
    const sender = {
      url: event.senderFrame?.url,
      isMainFrame: event.senderFrame?.parent === null,
      isMainWindowContents: event.sender === getMainWindow()?.webContents,
    };
    if (!isTrustedIpcSender(sender, trustedOrigins())) {
      log.warn('rejected IPC from untrusted sender', { channel: c, ...urlLogFields(sender.url ?? '') });
      return fail('VALIDATION_ERROR', 'untrusted sender');
    }
    return dispatchRequest(c, raw, h);
  });
}

export function hasHandler(c: ChannelName): boolean {
  return registered.has(c);
}
