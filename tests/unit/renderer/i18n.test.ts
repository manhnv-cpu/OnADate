import { afterEach, describe, expect, it } from 'vitest';
import { buildCatalog, catalog, interpolate, setLocale, t } from '../../../src/renderer/i18n/i18n';

// i18n.ts writes document.documentElement.lang on setLocale; a minimal stand-in keeps this a node-environment unit test.
const root = { lang: '' };
Object.assign(globalThis, { document: { documentElement: root } });

afterEach(() => setLocale('vi'));

describe('i18n', () => {
  it('test_i18n_missing_key_returns_key', () => {
    // Arrange + Act
    const text = t('nonexistent.feature.key');
    // Assert
    expect(text).toBe('nonexistent.feature.key');
  });

  it('test_i18n_known_key_returns_vietnamese_by_default_and_english_after_setLocale', () => {
    expect(t('toolbar.undo')).toBe('Hoàn tác');
    setLocale('en');
    expect(t('toolbar.undo')).toBe('Undo');
    expect(root.lang).toBe('en');
  });

  it('test_i18n_interpolate_replaces_known_params_and_keeps_unknown_placeholders', () => {
    expect(interpolate('Xin chào {name}, {count} mục, {missing}', { name: 'An', count: 3 })).toBe('Xin chào An, 3 mục, {missing}');
    expect(interpolate('không tham số {x}')).toBe('không tham số {x}');
  });

  it('test_i18n_interpolate_count_params_use_locale_grouping', () => {
    // Arrange + Act
    const vi = interpolate('Tối đa {max} câu', { max: 20000 });
    setLocale('en');
    const en = interpolate('At most {max} cues', { max: 20000 });
    // Assert
    expect(vi).toBe('Tối đa 20.000 câu');
    expect(en).toBe('At most 20,000 cues');
  });

  it.each(['count', 'max', 'skipped', 'found', 'unresolved', 'rest', 'page'])('test_i18n_interpolate_count_param_%s_at_1234_is_grouped_per_locale', (name) => {
    // Arrange
    const template = `{${name}}`;
    // Act
    const vi = interpolate(template, { [name]: 1234 });
    setLocale('en');
    const en = interpolate(template, { [name]: 1234 });
    // Assert: every count param is grouped (D7: values reach 20,000)
    expect([vi, en]).toEqual(['1.234', '1,234']);
  });

  it('test_i18n_interpolate_line_index_and_percent_params_stay_raw', () => {
    // Arrange
    const params = { line: 1234, n: 1234, percent: 1234, year: 2026, code: 4040, id: 98765 };
    // Act
    const text = interpolate('{line}|{n}|{percent}|{year}|{code}|{id}', params);
    // Assert
    expect(text).toBe('1234|1234|1234|2026|4040|98765');
  });

  it('test_i18n_interpolate_string_params_are_never_reformatted', () => {
    // Arrange + Act
    const text = interpolate('{count} {size}', { count: '20000', size: '1920x1080' });
    // Assert
    expect(text).toBe('20000 1920x1080');
  });

  it('test_i18n_buildCatalog_merges_feature_files_by_locale', () => {
    const c = buildCatalog({
      '../app/locales/vi.json': { 'app.a': 'A' },
      '../features/timeline/locales/vi.json': { 'timeline.b': 'B' },
      '../features/timeline/locales/en.json': { 'timeline.b': 'B-en' },
      '../features/timeline/locales/readme.json': { ignored: 'x' },
    });
    expect(c.vi).toEqual({ 'app.a': 'A', 'timeline.b': 'B' });
    expect(c.en).toEqual({ 'timeline.b': 'B-en' });
  });

  it('test_i18n_buildCatalog_duplicate_key_across_files_throws', () => {
    expect(() =>
      buildCatalog({ '../app/locales/vi.json': { 'x.k': '1' }, '../features/f/locales/vi.json': { 'x.k': '2' } }),
    ).toThrow(/duplicate i18n key "x.k"/);
  });

  it('test_i18n_real_catalogs_vi_and_en_have_identical_keys', () => {
    expect(Object.keys(catalog.vi).sort()).toEqual(Object.keys(catalog.en).sort());
    expect(Object.keys(catalog.vi).length).toBeGreaterThan(5);
  });
});
