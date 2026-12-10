// P14h step 1 (OQ-015): the VI and EN catalogs of every feature cover the same keys and the same {placeholders}, and every ErrorCode
// of the IPC contract has a user-facing message in both languages (src/renderer/features/notifications/error-messages.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { ERROR_CODES } from '../../../src/shared/ipc-error-codes';
import { catalog, setLocale } from '../../../src/renderer/i18n/i18n';
import { errorMessage, errorMessageKey } from '../../../src/renderer/features/notifications/error-messages';

// i18n.ts writes document.documentElement.lang on setLocale; a minimal stand-in keeps this a node-environment unit test.
Object.assign(globalThis, { document: { documentElement: { lang: '' } } });
afterEach(() => setLocale('vi'));

// Every catalog file on disk, grouped by the folder that owns it (features/<name>/locales or app/locales).
const files = import.meta.glob<Record<string, string>>('../../../src/renderer/{app,features/*}/locales/{vi,en}.json', { eager: true, import: 'default' });
const owners = new Map<string, { vi?: Record<string, string>; en?: Record<string, string> }>();
for (const [path, strings] of Object.entries(files)) {
  const owner = path.replace(/^.*\/src\/renderer\//, '').replace(/\/locales\/(vi|en)\.json$/, '');
  const lang = path.endsWith('/vi.json') ? 'vi' : 'en';
  owners.set(owner, { ...owners.get(owner), [lang]: strings });
}
const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();

describe('i18n coverage', () => {
  it('test_i18n_vi_and_en_key_sets_equal_for_every_feature', () => {
    // Arrange: every folder has both files, and the folder count is what the two globs found (nothing hidden, not an empty set)
    const viFiles = Object.keys(files).filter((f) => f.endsWith('/vi.json'));
    const enFiles = Object.keys(files).filter((f) => f.endsWith('/en.json'));
    expect(owners.size).toBeGreaterThan(0);
    expect(viFiles).toHaveLength(owners.size);
    expect(enFiles).toHaveLength(owners.size);
    // Act: per folder, keys present in one language only
    const unpaired = [...owners].flatMap(([owner, { vi, en }]) => {
      if (!vi || !en) return [`${owner}: missing ${vi ? 'en' : 'vi'}.json`];
      const onlyVi = Object.keys(vi).filter((k) => !(k in en));
      const onlyEn = Object.keys(en).filter((k) => !(k in vi));
      return [...onlyVi.map((k) => `${owner}: ${k} only in vi`), ...onlyEn.map((k) => `${owner}: ${k} only in en`)];
    });
    // Assert
    expect(unpaired).toEqual([]);
  });

  it('test_i18n_placeholders_match_between_vi_and_en_for_every_key', () => {
    // Arrange + Act: a {name} that one language drops or renames renders a literal "{name}" (or loses the value) in that language
    const mismatched = [...owners].flatMap(([owner, { vi = {}, en = {} }]) =>
      Object.keys(vi)
        .filter((k) => k in en && placeholders(vi[k] ?? '').join() !== placeholders(en[k] ?? '').join())
        .map((k) => `${owner}: ${k}`),
    );
    // Assert
    expect(mismatched).toEqual([]);
  });

  it('test_i18n_every_notify_error_key_belongs_to_an_ErrorCode', () => {
    // Arrange: a sentence whose code was removed from the contract would linger in the catalogs for ever
    const known = new Set<string>(ERROR_CODES.map((c) => errorMessageKey(c)));
    // Act
    const stale = (['vi', 'en'] as const).flatMap((lang) => Object.keys(catalog[lang]).filter((k) => k.startsWith('notify.error.') && !known.has(k)).map((k) => `${lang}: ${k}`));
    // Assert
    expect(stale).toEqual([]);
  });

  it('test_i18n_every_ErrorCode_has_vi_and_en_message', () => {
    // Arrange + Act: look every code up in both languages through the same function the toast uses
    const rows = ERROR_CODES.map((code) => {
      setLocale('vi');
      const vi = errorMessage(code);
      setLocale('en');
      return { code, key: errorMessageKey(code), vi, en: errorMessage(code) };
    });
    // Assert: a real sentence in each language (a missing key renders as the key itself), different per language, no raw placeholder, no code leaked
    for (const { code, key, vi, en } of rows) {
      expect(catalog.vi[key], `${code} vi`).toBeTruthy();
      expect(catalog.en[key], `${code} en`).toBeTruthy();
      expect(vi, `${code} vi`).not.toBe(key);
      expect(en, `${code} en`).not.toBe(key);
      expect(vi, code).not.toBe(en);
      expect(`${vi}${en}`, code).not.toMatch(/\{\w+\}|[A-Z]{3,}_[A-Z_]+/);
    }
    expect(rows).toHaveLength(ERROR_CODES.length);
  });
});
