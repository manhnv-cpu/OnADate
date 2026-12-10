// The language saved in settings.json, resolved BEFORE the first render (main.tsx), so an English user never sees a Vietnamese frame.
// Never throws and never waits for ever: a failed settings:get, a rejection, or no answer within LOCALE_TIMEOUT_MS gives 'vi'
// (a hung IPC must not leave a blank window). An answer that comes after the timeout is ignored: nothing can overwrite a language
// the user picked in the dialog later.
import type { Result } from '@shared/ipc-contract';
import type { AppSettings } from '@shared/project/project-types';

export const LOCALE_TIMEOUT_MS = 1500;
const FALLBACK: AppSettings['locale'] = 'vi';

export async function loadSavedLocale(getSettings: () => Promise<Result<AppSettings>>, timeoutMs: number = LOCALE_TIMEOUT_MS): Promise<AppSettings['locale']> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<AppSettings['locale']>((resolve) => {
    timer = setTimeout(() => resolve(FALLBACK), timeoutMs);
  });
  const saved = (async (): Promise<AppSettings['locale']> => {
    try {
      const r = await getSettings();
      return r.ok ? r.data.locale : FALLBACK;
    } catch {
      return FALLBACK;
    }
  })();
  try {
    return await Promise.race([saved, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
