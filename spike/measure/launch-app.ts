// Shared helper for the spike Playwright specs (throwaway).
import { _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import * as path from 'node:path';

export const SPIKE_DIR = path.resolve(__dirname, '..');
export const APP_MAIN = path.join(SPIKE_DIR, 'app', 'main.js');

export async function launchApp(env: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  // the host shell may export ELECTRON_RUN_AS_NODE=1, which makes the Electron binary behave as plain Node
  const base = { ...process.env } as Record<string, string | undefined>;
  delete base.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    args: [APP_MAIN],
    cwd: path.join(SPIKE_DIR, 'app'),
    env: { ...base, ...env } as Record<string, string>,
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
  return { app, page };
}
