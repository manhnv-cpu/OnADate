// subtitle:* channels. The logic is in subtitle-service.ts (Electron-free, unit tested); this file binds it to the IPC router and
// to the process-wide path guard.
import { registerHandler } from '../ipc/ipc-router';
import { resolveAllowed } from '../security/path-guard';
import { createSubtitleService } from './subtitle-service';

export function registerSubtitleIpc(): void {
  const service = createSubtitleService({ resolveAllowed });
  registerHandler('subtitle:importSrt', (req) => service.importSrt(req));
  registerHandler('subtitle:exportSrt', (req) => service.exportSrt(req));
}
