// P14h: the pure parts of the Settings dialog: what a typed value means as a setting, and how a byte count reads on screen.
import { describe, expect, it } from 'vitest';
import { GIB, MAX_AUTOSAVE_SEC, MAX_CACHE_LIMIT_GB, MIN_CACHE_LIMIT_GB, formatBytes, formatCacheLimitGb, parseAutosaveSec, parseCacheLimitGb } from '../../../../src/renderer/features/settings/settings-model';

// main's ceiling is read from its source text: importing settings-store.ts here would drag node-only code into the renderer typecheck.
const mainSource = Object.values(import.meta.glob('../../../../src/main/settings/settings-store.ts', { query: '?raw', import: 'default', eager: true }))[0];
const ceiling = /export const MAX_CACHE_LIMIT_BYTES = (\d+) \*\* (\d+);/.exec(typeof mainSource === 'string' ? mainSource : '');
const MAX_CACHE_LIMIT_BYTES = ceiling ? Number(ceiling[1]) ** Number(ceiling[2]) : Number.NaN;

describe('formatBytes', () => {
  it.each([
    [0, 'en', '0 B'],
    [1, 'en', '1 B'],
    [1023, 'en', '1023 B'],
    [1024, 'en', '1 KB'],
    [1536, 'en', '1.5 KB'],
    [1536, 'vi', '1,5 KB'],
    [5 * 1024 ** 2, 'en', '5 MB'],
    [20 * GIB, 'en', '20 GB'],
    [1024 ** 4, 'en', '1 TB'],
    [1024 ** 5, 'en', '1,024 TB'],
  ] as const)('test_formatBytes_%d_bytes_in_%s_reads_%s', (bytes, locale, expected) => {
    // Arrange + Act
    const text = formatBytes(bytes, locale);
    // Assert
    expect(text).toBe(expected);
  });

  it('test_formatBytes_negative_or_fractional_bytes_never_show_a_minus_or_decimals', () => {
    // Arrange + Act + Assert
    expect(formatBytes(-5, 'en')).toBe('0 B');
    expect(formatBytes(0.4, 'en')).toBe('0 B');
  });
});

describe('parseAutosaveSec', () => {
  it.each([
    ['1', 1],
    ['12', 12],
    [' 12 ', 12],
    ['12,0', 12],
    [String(MAX_AUTOSAVE_SEC), MAX_AUTOSAVE_SEC],
  ])('test_parseAutosaveSec_%j_is_accepted_as_%d', (text, expected) => {
    // Arrange + Act + Assert
    expect(parseAutosaveSec(text)).toBe(expected);
  });

  it.each(['0', '-1', '31', '100', '12.5', '12,5', '', '  ', 'abc', '1e1', '1.2,3', 'Infinity'])('test_parseAutosaveSec_%j_is_rejected', (text) => {
    // Arrange + Act + Assert: above 30 s (FR-002), below 1, not whole, not a number
    expect(parseAutosaveSec(text)).toBeNull();
  });
});

describe('parseCacheLimitGb', () => {
  it('test_parseCacheLimitGb_minimum_is_1_gb_in_the_ui_only', () => {
    // Arrange + Act + Assert
    expect(MIN_CACHE_LIMIT_GB).toBe(1);
  });

  it.each([
    ['20', 20 * GIB],
    ['1,5', 1.5 * GIB],
    ['1.5', 1.5 * GIB],
    ['1', GIB],
    [String(MAX_CACHE_LIMIT_GB), MAX_CACHE_LIMIT_GB * GIB],
  ])('test_parseCacheLimitGb_%j_is_%d_bytes', (text, bytes) => {
    // Arrange + Act + Assert
    expect(parseCacheLimitGb(text)).toBe(bytes);
  });

  it.each(['0', '0,5', '0.999', String(MAX_CACHE_LIMIT_GB + 1), '1024.0001', '1024,0001', '2000', '-1', '', 'abc', '1e3'])('test_parseCacheLimitGb_%j_is_rejected', (text) => {
    // Arrange + Act + Assert: below the 1 GB floor (T-089: 0 would make main evict every thumbnail and proxy), above the 1 TiB ceiling main would clamp silently, negative, not a number
    expect(parseCacheLimitGb(text)).toBeNull();
  });

  it('test_parseCacheLimitGb_renderer_ceiling_equals_the_ceiling_main_clamps_to', () => {
    // Arrange + Act: main stores anything above MAX_CACHE_LIMIT_BYTES clamped, never rejected, so the dialog must refuse it first
    const rendererCeiling = parseCacheLimitGb(String(MAX_CACHE_LIMIT_GB));
    // Assert: the two constants (not shared yet) say the same thing (NaN = main's declaration changed shape: update the regex), and a GB more is out of reach
    expect(Number.isNaN(MAX_CACHE_LIMIT_BYTES)).toBe(false);
    expect(MAX_CACHE_LIMIT_GB * GIB).toBe(MAX_CACHE_LIMIT_BYTES);
    expect(rendererCeiling).toBe(MAX_CACHE_LIMIT_BYTES);
    expect(parseCacheLimitGb(String((MAX_CACHE_LIMIT_BYTES + GIB) / GIB))).toBeNull();
  });

  it('test_formatCacheLimitGb_round_trips_through_parseCacheLimitGb_in_both_languages', () => {
    // Arrange
    const bytes = 1.5 * GIB;
    // Act
    const vi = formatCacheLimitGb(bytes, 'vi');
    const en = formatCacheLimitGb(bytes, 'en');
    // Assert
    expect([vi, en]).toEqual(['1,5', '1.5']);
    expect(parseCacheLimitGb(vi)).toBe(bytes);
    expect(parseCacheLimitGb(en)).toBe(bytes);
  });
});
