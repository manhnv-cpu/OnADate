import { describe, expect, it } from 'vitest';
import { formatNumber, parseNumber } from '../../../src/renderer/i18n/number-format';

describe('number-format', () => {
  it('test_formatNumber_vi_uses_decimal_comma', () => {
    // Arrange + Act + Assert
    expect(formatNumber(1.5, 'vi')).toBe('1,5');
    expect(formatNumber(-0.25, 'vi')).toBe('-0,25');
    expect(formatNumber(0, 'vi')).toBe('0');
    expect(formatNumber(2, 'vi')).toBe('2');
  });

  it('test_formatNumber_en_uses_decimal_point', () => {
    expect(formatNumber(1.5, 'en')).toBe('1.5');
  });

  it('test_formatNumber_float_noise_is_rounded', () => {
    // Arrange: 0.1 + 0.2 = 0.30000000000000004
    const noisy = 0.1 + 0.2;
    // Act + Assert
    expect(formatNumber(noisy, 'vi')).toBe('0,3');
    expect(formatNumber(noisy, 'en')).toBe('0.3');
  });

  it('test_formatNumber_large_value_has_no_thousands_separator', () => {
    expect(formatNumber(12345.5, 'vi')).toBe('12345,5');
  });

  it('test_formatNumber_negative_zero_shows_zero', () => {
    expect(formatNumber(-0, 'vi')).toBe('0');
  });

  it('test_parseNumber_accepts_comma_and_point_as_decimal', () => {
    expect(parseNumber('0,5')).toBe(0.5);
    expect(parseNumber('0.5')).toBe(0.5);
    expect(parseNumber(' -1 ')).toBe(-1);
  });

  it('test_parseNumber_rejects_empty_text_and_mixed_separators', () => {
    for (const text of ['', '   ', 'abc', '1.2,3', '1,2,3', '1e5', 'Infinity']) expect(parseNumber(text)).toBeNull();
  });

  it('test_parseNumber_accepts_bare_leading_separator_and_sign_forms', () => {
    // Policy: a user typing ",5" (vi) or ".5" means 0.5; an explicit "+" or "-" sign is allowed before either form
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber(',5')).toBe(0.5);
    expect(parseNumber('-.5')).toBe(-0.5);
    expect(parseNumber('-,5')).toBe(-0.5);
    expect(parseNumber('+1')).toBe(1);
  });

  it('test_parseNumber_accepts_trailing_separator_as_whole_number', () => {
    // Policy: "1," is a half-typed "1,5": it reads as 1, never as an error
    expect(parseNumber('1,')).toBe(1);
    expect(parseNumber('1.')).toBe(1);
  });

  it('test_parseNumber_rejects_lone_separator_lone_sign_and_inner_space', () => {
    for (const text of [',', '.', '-', '+', '-,', '1 5']) expect(parseNumber(text)).toBeNull();
  });
});
