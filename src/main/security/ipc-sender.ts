// An IPC call is accepted only from the main window's webContents, from its main frame, at a trusted URL.
import { isTrustedUrl } from './trusted-sender';
import type { TrustedOrigins } from './trusted-sender';

export interface IpcSenderInfo {
  url: string | undefined;
  isMainFrame: boolean;
  isMainWindowContents: boolean;
}

export function isTrustedIpcSender(sender: IpcSenderInfo, origins: TrustedOrigins): boolean {
  return sender.isMainFrame && sender.isMainWindowContents && isTrustedUrl(sender.url, origins);
}
