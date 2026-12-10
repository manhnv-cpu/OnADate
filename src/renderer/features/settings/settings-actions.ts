// What the Settings dialog does through the existing channels (settings:get, settings:set, cache:getUsage, cache:clear).
// A failure becomes an error toast; nothing here throws.
import type { AppSettings } from '@shared/project/project-types';
import { api } from '../../api';
import { getLocale, setLocale } from '../../i18n/i18n';
import { pushError } from '../notifications';

export async function loadSettings(): Promise<AppSettings | null> {
  const r = await api.invoke('settings:get', {});
  if (!r.ok) pushError(r.error.code);
  return r.ok ? r.data : null;
}

/** Saves one change. Returns the stored settings, or null (the caller puts the field back) after showing the toast. */
export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings | null> {
  const r = await api.invoke('settings:set', patch);
  if (!r.ok) pushError(r.error.code);
  return r.ok ? r.data : null;
}

/** Language: the UI switches first (no wait for disk); a failed save puts the previous language back. */
export async function saveLocale(next: AppSettings['locale']): Promise<void> {
  const previous = getLocale();
  setLocale(next);
  if ((await saveSettings({ locale: next })) === null) setLocale(previous);
}

export async function loadCacheUsage(): Promise<{ bytes: number; limitBytes: number } | null> {
  const r = await api.invoke('cache:getUsage', {});
  if (!r.ok) pushError(r.error.code);
  return r.ok ? r.data : null;
}

/** Returns the freed bytes, or null after a toast (JOB_RUNNING while a job or export runs). */
export async function clearCache(): Promise<number | null> {
  const r = await api.invoke('cache:clear', { scope: 'all' });
  if (!r.ok) pushError(r.error.code);
  return r.ok ? r.data.freedBytes : null;
}
