// BETO is for personal use (owner 2026-12-06): there is no update feed and no updater library. Both channels answer with a
// fixed result and never touch the network, so contract v4 has no "not implemented" channel.
import { fail, ok } from '@shared/app-error';
import type { Empty, Result } from '@shared/ipc-contract';

export function checkForUpdate(): Result<{ available: boolean; version?: string }> {
  return ok({ available: false });
}

export function installUpdate(): Result<Empty> {
  return fail('UPDATE_NOT_DOWNLOADED', 'No update has been downloaded');
}
