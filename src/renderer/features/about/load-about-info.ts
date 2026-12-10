// Reads app:getInfo for the About dialog. A Result is the contract, but a rejected invoke (preload gone, window closing) must still
// end in an error state instead of leaving the dialog on "Reading…" forever.
import type { IpcChannels, Result } from '@shared/ipc-contract';

export type AppInfo = IpcChannels['app:getInfo']['res'];
export type AboutInfoState = { ok: true; data: AppInfo } | { ok: false; code: string };

export async function loadAboutInfo(invoke: () => Promise<Result<AppInfo>>): Promise<AboutInfoState> {
  try {
    const r = await invoke();
    return r.ok ? { ok: true, data: r.data } : { ok: false, code: r.error.code };
  } catch {
    return { ok: false, code: 'INTERNAL' };
  }
}
