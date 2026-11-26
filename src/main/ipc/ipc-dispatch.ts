// Pure core of the IPC router: validate the payload against its schema, run the handler, never throw.
// Electron-free so it can be unit tested; ipc-router.ts binds it to ipcMain.
import { fail } from '@shared/app-error';
import type { ChannelName, IpcChannels, Result } from '@shared/ipc-contract';
import { validateRequest } from '@shared/ipc-schemas';
import { errorCode } from '../jobs/error-code';
import { log } from '../logging/logger';

export type Handler<C extends ChannelName> = (req: IpcChannels[C]['req']) => Promise<Result<IpcChannels[C]['res']>>;

export async function dispatchRequest<C extends ChannelName>(channel: C, raw: unknown, handler: Handler<C>): Promise<Result<IpcChannels[C]['res']>> {
  const validation = validateRequest(channel, raw);
  if (!validation.ok) return fail('VALIDATION_ERROR', `invalid payload for ${channel}`, { errors: validation.errors });
  try {
    // validateRequest proved `raw` matches the channel schema, which mirrors IpcChannels[C]['req'].
    return await handler(raw as IpcChannels[C]['req']);
  } catch (err) {
    log.error('ipc handler threw', { channel, code: errorCode(err) });
    return fail('INTERNAL', `internal error in ${channel}`);
  }
}
