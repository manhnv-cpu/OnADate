import { fail } from '@shared/app-error';
import { IPC_CHANNEL_NAMES } from '@shared/ipc-contract';
import { registerAppIpc } from '../app/app-ipc';
import { registerDialogIpc } from '../dialog/dialog-ipc';
import { registerExportIpc } from '../export/export-ipc';
import { registerJobsIpc } from '../jobs/jobs-ipc';
import { registerMediaIpc } from '../media/media-ipc';
import { registerRelinkIpc } from '../media/relink-ipc';
import { registerProjectIpc } from '../project/project-ipc';
import { registerSettingsIpc } from '../settings/settings-ipc';
import { registerSubtitleIpc } from '../subtitle/subtitle-ipc';
import { registerUpdateIpc } from '../update/update-ipc';
import { hasHandler, registerHandler } from './ipc-router';

/** Each phase registers its own channels in its `*-ipc.ts`; channels nobody owns yet answer with a typed INTERNAL error. */
export function registerAllHandlers(): void {
  registerDialogIpc();
  registerAppIpc();
  registerProjectIpc();
  registerSettingsIpc();
  registerMediaIpc();
  registerRelinkIpc();
  registerJobsIpc();
  registerSubtitleIpc();
  registerExportIpc();
  registerUpdateIpc();
  for (const channel of IPC_CHANNEL_NAMES) {
    if (!hasHandler(channel)) registerHandler(channel, async () => fail('INTERNAL', `${channel} is not implemented yet`, { channel }));
  }
}
