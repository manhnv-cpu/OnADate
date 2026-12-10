// VI/EN strings (OQ-015). Catalogs are merged from every `locales/{vi,en}.json` found by glob, so a feature adds its
// strings by dropping a file in its own folder. Keys are namespaced by the feature ("timeline.addTrack"); a duplicate key
// across files is a build-time error. A missing key renders as the key itself (visible in review, never a blank).
import { useSyncExternalStore } from 'react';

export type Locale = 'vi' | 'en';
export type Catalog = Record<Locale, Record<string, string>>;
type Params = Record<string, string | number>;

export function buildCatalog(modules: Record<string, Record<string, string>>): Catalog {
  const catalog: Catalog = { vi: {}, en: {} };
  for (const [file, strings] of Object.entries(modules)) {
    const locale = file.endsWith('/vi.json') ? 'vi' : file.endsWith('/en.json') ? 'en' : null;
    if (!locale) continue;
    for (const [key, value] of Object.entries(strings)) {
      if (key in catalog[locale]) throw new Error(`duplicate i18n key "${key}" (${locale}) in ${file}`);
      catalog[locale][key] = value;
    }
  }
  return catalog;
}

export const catalog: Catalog = buildCatalog(
  import.meta.glob<Record<string, string>>(['../app/locales/*.json', '../features/*/locales/*.json'], { eager: true, import: 'default' }),
);

let locale: Locale = 'vi';
const listeners = new Set<() => void>();

// D7: only these params are counts and get locale digit grouping (vi "20.000", en "20,000"). Everything else (line
// numbers, cue index {n}, {percent}, years, codes, ids) renders raw. Allow-list, so a new numeric param stays raw.
const COUNT_PARAMS: ReadonlySet<string> = new Set(['count', 'max', 'skipped', 'found', 'unresolved', 'rest', 'page']);
const numberFormats = new Map<Locale, Intl.NumberFormat>();

function formatParam(name: string, value: string | number): string {
  if (typeof value !== 'number' || !COUNT_PARAMS.has(name)) return String(value);
  let fmt = numberFormats.get(locale);
  if (!fmt) numberFormats.set(locale, (fmt = new Intl.NumberFormat(locale)));
  return fmt.format(value);
}

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : formatParam(name, value);
  });
}

export function t(key: string, params?: Params): string {
  const template = catalog[locale][key];
  return template === undefined ? key : interpolate(template, params);
}

export function getLocale(): Locale {
  return locale;
}

export function setLocale(l: Locale): void {
  if (l === locale) return;
  locale = l;
  document.documentElement.lang = l;
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-renders the component when the locale changes. */
export function useT(): typeof t {
  useSyncExternalStore(subscribe, getLocale);
  return t;
}
