// update:* channels. Fixed answers from update-service.ts (no feed, no network).
import { registerHandler } from '../ipc/ipc-router';
import { checkForUpdate, installUpdate } from './update-service';

export function registerUpdateIpc(): void {
  registerHandler('update:check', async () => checkForUpdate());
  registerHandler('update:install', async () => installUpdate());
}
