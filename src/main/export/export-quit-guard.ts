// Quit while an export runs (owner Q3, decision D1): a native dialog owned by main, not a renderer modal (no channel can quit the
// app from the renderer). `before-quit` is vetoed at once (preventDefault must be synchronous), the dialog is asked, and only
// "cancel export and quit" calls app.quit() again; that second `before-quit` passes and `will-quit` cancels the jobs
// (cancel-on-quit.ts). "Keep exporting" leaves the app and the job as they were. The app:beforeQuit event is not used.
import { logCode } from '../jobs/error-code';
import { log } from '../logging/logger';

interface QuitEvent {
  preventDefault(): void;
}
export interface QuitGuardApp {
  on(event: 'before-quit', listener: (e: QuitEvent) => void): unknown;
  quit(): void;
}
export interface QuitGuardDeps {
  hasRunningExport(): boolean;
  showMessageBox(o: { type: 'warning'; buttons: string[]; defaultId: number; cancelId: number; message: string; detail: string }): Promise<{ response: number }>;
  locale(): 'vi' | 'en';
}

const TEXTS = {
  vi: { message: 'Đang xuất video', detail: 'Thoát bây giờ sẽ huỷ việc xuất và xoá file dở.', keep: 'Tiếp tục xuất', quit: 'Huỷ xuất và thoát' },
  en: { message: 'A video is being exported', detail: 'Quitting now cancels the export and deletes the partial file.', keep: 'Keep exporting', quit: 'Cancel export and quit' },
};

export function installExportQuitGuard(app: QuitGuardApp, d: QuitGuardDeps): void {
  let confirmed = false;
  let asking = false;
  app.on('before-quit', (event) => {
    if (confirmed || !d.hasRunningExport()) return;
    event.preventDefault();
    if (asking) return;
    asking = true;
    const t = TEXTS[d.locale()];
    d.showMessageBox({ type: 'warning', buttons: [t.keep, t.quit], defaultId: 0, cancelId: 0, message: t.message, detail: t.detail })
      .then((r) => {
        if (r.response !== 1) return;
        confirmed = true;
        app.quit();
      })
      .catch((err: unknown) => log.warn('quit confirmation failed', { code: logCode(err) }))
      .finally(() => void (asking = false));
  });
}
