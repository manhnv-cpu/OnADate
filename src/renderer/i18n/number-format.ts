// Decimal numbers in the inspector fields (P14e, D4): `vi` shows a comma ("1,5"), `en` a point ("1.5"); parsing takes both.
// No thousands separator on purpose: a field holds a small setting (gain, seconds, percent), not a count (counts go through i18n.ts).
import type { Locale } from './i18n';

const DECIMALS = 6;
// An optional sign, digits with at most one "." or ",", or a bare ".5" / ",5". Exponents, "Infinity" and two separators are not numbers here.
const PLAIN_NUMBER = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/;

/** `1.5` → "1,5" (vi) / "1.5" (en). Rounded to 6 decimals so float noise (0.1 + 0.2) is not shown; trailing zeros dropped; never "-0". */
export function formatNumber(value: number, locale: Locale): string {
  if (!Number.isFinite(value)) return String(value);
  const text = String(Number(value.toFixed(DECIMALS)));
  return locale === 'vi' ? text.replace('.', ',') : text;
}

/** "0,5" and "0.5" → 0.5; surrounding spaces ignored. Empty text, letters or mixed separators ("1.2,3") → null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!PLAIN_NUMBER.test(trimmed)) return null;
  const n = Number(trimmed.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
