// S-01 hostile rows for the `lutyuv-linear` kind that validate-filter-script.test.ts could not hold (that file is at the 200-line limit), and the
// run-time fail-closed tail of `valueAllowed`. Each row is one way a looser regex would let text through: an empty integer part on the C side (V3f),
// a `.` where K's sign goes (V6d), a non-ASCII digit on the K side (VU2), any character in place of a decimal point on either side (VDOT, VDOT2).
// Non-ASCII characters are written as escapes so the file stays plain ASCII.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';

const graphOf = (y: string): string => `[0:v]lutyuv=y=${y}[l0]`;
const BASE = '(val-128)*1.000000+0.000000';

describe('lutyuv-linear hostile rows', () => {
  it('test_validateFilterScript_lutyuv_well_formed_baseline_accepted', () => {
    // Arrange + Act + Assert: the rows below differ from this one by a single character each
    expect(validateFilterScript(graphOf(BASE)).ok).toBe(true);
    expect(validateFilterScript(graphOf('(val-128)*0.500000-12.250000')).ok).toBe(true);
  });

  const rows: [string, string][] = [
    ['C_without_integer_part_V3f', '(val-128)*.500000+0.000000'],
    ['K_without_integer_part', '(val-128)*1.000000+.500000'],
    ['K_sign_is_a_dot_V6d', '(val-128)*1.000000.0.000000'],
    ['K_sign_is_a_slash', '(val-128)*1.000000/0.000000'],
    ['K_sign_is_a_star', '(val-128)*1.000000*0.000000'],
    ['K_integer_digit_arabic_indic_VU2', '(val-128)*1.000000+١.000000'],
    ['K_decimal_digit_arabic_indic', '(val-128)*1.000000+0.00000١'],
    ['C_decimal_digit_arabic_indic', '(val-128)*1.00000١+0.000000'],
    ['K_integer_digit_fullwidth', '(val-128)*1.000000+０.000000'],
    ['C_decimal_point_is_x_VDOT', '(val-128)*1x000000+0.000000'],
    ['C_decimal_point_is_a_backslash_VDOT', '(val-128)*1\\000000+0.000000'],
    ['C_decimal_point_is_a_slash_VDOT', '(val-128)*1/000000+0.000000'],
    ['C_decimal_point_is_a_comma_VDOT', '(val-128)*1,000000+0.000000'],
    ['C_decimal_point_is_a_colon_VDOT', '(val-128)*1:000000+0.000000'],
    ['C_decimal_point_is_a_space_VDOT', '(val-128)*1 000000+0.000000'],
    ['C_decimal_point_is_a_digit_VDOT', '(val-128)*1500000+0.000000'],
    ['K_decimal_point_is_x_VDOT2', '(val-128)*1.000000+0x000000'],
    ['K_decimal_point_is_a_backslash_VDOT2', '(val-128)*1.000000+0\\000000'],
    ['K_decimal_point_is_a_slash_VDOT2', '(val-128)*1.000000+0/000000'],
    ['K_decimal_point_is_a_comma_VDOT2', '(val-128)*1.000000+0,000000'],
    ['K_decimal_point_is_a_colon_VDOT2', '(val-128)*1.000000+0:000000'],
    ['K_decimal_point_is_a_newline_VDOT2', '(val-128)*1.000000+0\n000000'],
  ];
  for (const [name, value] of rows) {
    it(`test_validateFilterScript_lutyuv_hostile_${name}_rejected`, () => {
      // Arrange
      const graph = graphOf(value);
      // Act
      const result = validateFilterScript(graph);
      // Assert: refused, whichever of the checks sees it first
      expect(result.ok).toBe(false);
    });
  }
});

describe('valueAllowed tail (fail closed at run time)', () => {
  afterEach(() => {
    vi.doUnmock('@shared/export-compiler/filter-option-schema');
    vi.resetModules();
  });

  it('test_validateFilterScript_unknown_string_kind_refuses_every_value_even_empty_or_its_own_name', async () => {
    // Arrange: a schema with a string kind no branch of `valueAllowed` knows (what a later phase would add and forget to branch on)
    vi.resetModules();
    vi.doMock('@shared/export-compiler/filter-option-schema', () => ({ FILTER_OPTION_SCHEMA: { lutyuv: { y: 'future-kind' }, hue: { s: 'number' } } }));
    const { validateFilterScript: validate } = await import('@shared/export-compiler/validate-filter-script');
    // Act
    const results = ['', 'future-kind', '1', BASE, 'val'].map((v) => validate(graphOf(v)).ok);
    // Assert: the mock is live (a known kind still works) and nothing is accepted for the unknown one
    expect(validate('[0:v]hue=s=1.5[l0]').ok).toBe(true);
    expect(results).toEqual([false, false, false, false, false]);
  });
});
