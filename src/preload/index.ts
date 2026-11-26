// Sandboxed preload: the ONLY bridge between the untrusted renderer and main. It exposes `window.api` (see WindowApi)
// and nothing else: no ipcRenderer, no process, no require. Bundled without node_modules (sandbox restriction).
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { fail, ok } from '@shared/app-error';
import { isChannelName, isEventName } from '@shared/ipc-contract';
import type { ChannelName, EventName, IpcChannels, IpcEvents, Result, WindowApi } from '@shared/ipc-contract';

/** Channels only the preload itself may call. A compromised renderer must not be able to register arbitrary paths. */
const INTERNAL_CHANNELS: ReadonlySet<string> = new Set(['dialog:registerDropped']);

async function callMain<C extends ChannelName>(channel: C, req: IpcChannels[C]['req']): Promise<Result<IpcChannels[C]['res']>> {
  try {
    return await ipcRenderer.invoke(channel, req);
  } catch {
    return fail('INTERNAL', `IPC call to ${channel} failed`);
  }
}

function pathOf(file: File): string {
  try {
    return webUtils.getPathForFile(file);
  } catch {
    return '';
  }
}

const api: WindowApi = {
  async invoke(channel, req) {
    if (!isChannelName(channel) || INTERNAL_CHANNELS.has(channel)) return fail('VALIDATION_ERROR', `unknown channel: ${String(channel)}`);
    return callMain(channel, req);
  },
  on<E extends EventName>(event: E, cb: (payload: IpcEvents[E]) => void): () => void {
    if (!isEventName(event)) return () => undefined;
    const listener = (_e: unknown, payload: IpcEvents[E]): void => cb(payload);
    ipcRenderer.on(event, listener);
    return () => void ipcRenderer.removeListener(event, listener);
  },
  async registerDroppedFiles(files) {
    if (!Array.isArray(files)) return fail('VALIDATION_ERROR', 'registerDroppedFiles expects an array of File');
    const paths = files.map(pathOf).filter((p) => p !== '');
    if (paths.length === 0) return ok({ paths: [], skipped: [] });
    return callMain('dialog:registerDropped', { paths });
  },
};

contextBridge.exposeInMainWorld('api', api);
