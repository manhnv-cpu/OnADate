import type { EventName, IpcEvents } from '@shared/ipc-contract';
import { getMainWindow } from './main-window';

/** main -> renderer event (job:progress, update:available, ...). Delivered to the main window only (audit P04 S-01: no other window may see job events). */
export function sendToRenderer<E extends EventName>(e: E, payload: IpcEvents[E]): void {
  const win = getMainWindow();
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(e, payload);
}
