// settings.json (DATABASE_DESIGN "Dữ liệu cục bộ"). Reading never fails on a damaged file: bad fields fall back to defaults.
// Writing validates the patch (autosaveIntervalSec 1..30, FR-002) and returns a typed error instead of throwing.
import { join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { AppSettings } from '@shared/project/project-types';
import { log } from '../logging/logger';
import { mapIoError } from '../project/io-errors';
import { createSerialQueue, readJsonFile, readJsonFileSync, writeJsonFile } from './json-file';

export const MAX_AUTOSAVE_INTERVAL_SEC = 30;
/** Ceiling of cacheLimitBytes (1 TiB). A PM default, not an owner decision: without one a renderer could set 2^53 and switch eviction off (P04 re-audit R1-03). Clamped here because the IPC schema is frozen until contract v3. */
export const MAX_CACHE_LIMIT_BYTES = 1024 ** 4;
export const DEFAULT_SETTINGS: AppSettings = { schemaVersion: 1, locale: 'vi', cacheLimitBytes: 21474836480, autosaveIntervalSec: 20, defaultQuality: 1 };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isLocale = (v: unknown): v is AppSettings['locale'] => v === 'vi' || v === 'en';
const isQuality = (v: unknown): v is AppSettings['defaultQuality'] => v === 0 || v === 1 || v === 2;
const isIntervalSec = (v: unknown): v is number => isInt(v) && v >= 1 && v <= MAX_AUTOSAVE_INTERVAL_SEC;
const FIELDS: { [K in keyof AppSettings]: (v: unknown) => boolean } = {
  schemaVersion: (v) => v === 1,
  locale: isLocale,
  cacheLimitBytes: (v) => isInt(v) && v >= 0,
  autosaveIntervalSec: isIntervalSec,
  defaultQuality: isQuality,
};
const KEYS = Object.keys(FIELDS);

/** Field by field: a value that fails its rule falls back to the default instead of poisoning the whole file. */
function fromDisk(value: unknown): AppSettings {
  const raw: Record<string, unknown> = typeof value === 'object' && value !== null ? { ...value } : {};
  const d = DEFAULT_SETTINGS;
  return {
    schemaVersion: 1,
    locale: isLocale(raw.locale) ? raw.locale : d.locale,
    cacheLimitBytes: isInt(raw.cacheLimitBytes) && raw.cacheLimitBytes >= 0 ? Math.min(raw.cacheLimitBytes, MAX_CACHE_LIMIT_BYTES) : d.cacheLimitBytes,
    autosaveIntervalSec: isIntervalSec(raw.autosaveIntervalSec) ? raw.autosaveIntervalSec : d.autosaveIntervalSec,
    defaultQuality: isQuality(raw.defaultQuality) ? raw.defaultQuality : d.defaultQuality,
  };
}

function isValidField(key: string, value: unknown): boolean {
  const rule = Object.entries(FIELDS).find(([k]) => k === key)?.[1];
  return rule !== undefined && rule(value);
}

export type SettingsListener = (settings: AppSettings) => void;

export function createSettingsStore(file: string) {
  const serial = createSerialQueue();
  // Snapshot for synchronous readers (P04 hot paths): loaded once here, replaced after every successful write.
  let current: AppSettings = fromDisk(readJsonFileSync(file));
  const listeners = new Set<SettingsListener>();
  const read = async (): Promise<AppSettings> => {
    const r = await readJsonFile(file);
    return r.kind === 'ok' ? fromDisk(r.value) : { ...DEFAULT_SETTINGS };
  };
  return {
    /** Throws only for errors such as EACCES (settings:get maps them to IO_PERMISSION_DENIED). */
    read,
    /** Last loaded or written settings (defaults when the file was missing or damaged). A copy: callers cannot edit the store. */
    snapshot: (): AppSettings => ({ ...current }),
    /** `listener` runs after every successful write with the new settings; returns the unsubscribe function. */
    onChange(listener: SettingsListener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    write(patch: unknown): Promise<Result<AppSettings>> {
      return serial(async () => {
        if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) return fail('VALIDATION_ERROR', 'settings patch must be an object');
        const entries = Object.entries(patch);
        const bad = entries.filter(([k, v]) => !KEYS.includes(k) || !isValidField(k, v)).map(([k]) => k);
        if (bad.length > 0) return fail('VALIDATION_ERROR', 'invalid settings value', { fields: bad });
        try {
          const next = fromDisk({ ...(await read()), ...Object.fromEntries(entries) }); // patch already validated
          await writeJsonFile(file, next);
          current = next;
          for (const listener of [...listeners]) {
            try {
              listener({ ...next });
            } catch {
              log.warn('settings listener threw'); // a subscriber bug must not turn a saved write into an error
            }
          }
          return ok(next);
        } catch (err) {
          return mapIoError(err);
        }
      });
    },
  };
}

// Process-wide store, bound to userData/settings.json by registerSettingsIpc (kept Electron-free so unit tests can import this file).
let active: ReturnType<typeof createSettingsStore> | null = null;
// Module-level listeners outlive configureSettings, so a subscriber may register before the store exists.
const moduleListeners = new Set<SettingsListener>();
export function configureSettings(userDataDir: string): void {
  active = createSettingsStore(join(userDataDir, 'settings.json'));
  active.onChange((s) => {
    for (const listener of [...moduleListeners]) {
      try {
        listener(s);
      } catch {
        log.warn('settings listener threw');
      }
    }
  });
}
/**
 * Sync view of the settings for main-process code. Before `configureSettings` has bound the store (registerSettingsIpc, at
 * startup) it returns the DEFAULTS, not an error and not the file's values: an early caller sees defaults and must subscribe
 * with `onSettingsChanged` or read again after startup if it needs the user's values. Always a copy.
 */
export const getSettingsSnapshot = (): AppSettings => (active ? active.snapshot() : { ...DEFAULT_SETTINGS });
/** Called after every successful `settings:set`; returns the unsubscribe function. */
export function onSettingsChanged(listener: SettingsListener): () => void {
  moduleListeners.add(listener);
  return () => void moduleListeners.delete(listener);
}
function store(): ReturnType<typeof createSettingsStore> {
  if (!active) throw new Error('settings store is not configured');
  return active;
}
export const readSettings = (): Promise<AppSettings> => store().read();
export const writeSettings = (patch: Partial<AppSettings>): Promise<Result<AppSettings>> => store().write(patch);
