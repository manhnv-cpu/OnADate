// Pure parts of the Settings dialog: what a text field means as a setting, and how a byte count reads on screen.
import type { Locale } from '../../i18n/i18n';
import { formatNumber, parseNumber } from '../../i18n/number-format';

export const GIB = 1024 ** 3;
/** Same ceiling as main (MAX_CACHE_LIMIT_BYTES, 1 TiB): a value above it would be clamped silently there. */
export const MAX_CACHE_LIMIT_GB = 1024;
/** UI floor only (T-089): main still accepts 0, but 0 evicts every proxy, thumbnail and waveform after each job. "Clear cache" is the way to free the space. */
export const MIN_CACHE_LIMIT_GB = 1;
export const MIN_AUTOSAVE_SEC = 1;
export const MAX_AUTOSAVE_SEC = 30; // FR-002

/** "20" / "1,5" / "1.5" GB -> bytes; null when it is not a number in 1..1024. */
export function parseCacheLimitGb(text: string): number | null {
  const gb = parseNumber(text);
  return gb === null || gb < MIN_CACHE_LIMIT_GB || gb > MAX_CACHE_LIMIT_GB ? null : Math.round(gb * GIB);
}

export const formatCacheLimitGb = (bytes: number, locale: Locale): string => formatNumber(bytes / GIB, locale);

/** Whole seconds in 1..30; null for anything else (empty, "12.5", "abc", 31). */
export function parseAutosaveSec(text: string): number | null {
  const n = parseNumber(text);
  return n !== null && Number.isInteger(n) && n >= MIN_AUTOSAVE_SEC && n <= MAX_AUTOSAVE_SEC ? n : null;
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** 1536 -> "1.5 KB" (vi: "1,5 KB"). Binary steps (1 KB = 1024 B), one decimal, none for plain bytes. */
export function formatBytes(bytes: number, locale: Locale): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(Math.round(value)) : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  return `${text} ${UNITS[unit]}`;
}
