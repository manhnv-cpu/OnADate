// Children must not outlive the app, but a quit can still be vetoed: `before-quit` fires before the windows are asked to
// close, and the renderer's close guard cancels the close when the project has unsaved edits (Cmd+Q included). Only
// `will-quit` (all windows closed, the quit is certain) may cancel jobs. SIGTERM goes out synchronously inside
// cancelAll(); the 2 s SIGKILL escalation is moot once the process exits.
import { errorCode } from './error-code';

interface QuitEvents {
  on(event: 'will-quit', listener: () => void): unknown;
}
interface Cancellable {
  cancelAll(): Promise<void>;
}

export function installCancelOnQuit(app: QuitEvents, runner: Cancellable, log: { warn(msg: string, meta?: Record<string, unknown>): void } = { warn: () => undefined }): void {
  app.on('will-quit', () => {
    runner.cancelAll().catch((err: unknown) => log.warn('cancelling jobs on quit failed', { code: errorCode(err) }));
  });
}
