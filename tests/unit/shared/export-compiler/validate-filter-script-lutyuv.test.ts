// P12a (D1) colour in the filter validator: `lutyuv` takes ONE closed linear expression (kind `lutyuv-linear`) and `hue` a saturation (the build has
// no `eq`). Split out of validate-filter-script.test.ts to keep both files under 200 lines; the exhaustive hostile table is in the `-lutyuv-hostile` file.
import { describe, expect, it } from 'vitest';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';

const reason = (g: string): string | undefined => {
  const r = validateFilterScript(g);
  return r.ok ? undefined : (r.error.details as { reason?: string } | undefined)?.reason;
};

describe('validateFilterScript colour (lutyuv, hue)', () => {
  it('test_validateFilterScript_lutyuv_linear_and_hue_s_accepted', () => {
    // Arrange: what colorFilterParts writes, after the per-clip chain
    const graphs = [
      '[0:v]format=pix_fmts=yuv420p,lutyuv=y=(val-128)*1.500000+179.000000,hue=s=1.500000[c0]',
      '[0:v]lutyuv=y=(val-128)*1.800000-127.000000[c0]',
      '[0:v]lutyuv=y=(val-128)*0.000000+0.000000,hue=s=0.000000[c0]',
      '[0:v]hue=s=3.000000[c0]',
    ];
    // Act
    const results = graphs.map((g) => validateFilterScript(g));
    // Assert
    expect(results).toEqual(graphs.map(() => ({ ok: true, data: {} })));
  });

  it.each([
    "'(val-128)*1.000000+0.000000'",
    '(val-128)*1.000000+0.000000:u=val',
    'clip(val,0,255)',
    '(val-128)*1+0',
  ])('test_validateFilterScript_lutyuv_value_quoted_or_extra_tokens_rejected (%s)', (value) => {
    // Arrange
    const graph = `[0:v]lutyuv=y=${value}[o]`;
    // Act
    const r = reason(graph);
    // Assert: the extra `u=val` is a second option, `u` is not in the schema; everything else fails the closed value regex
    expect(r).toBe(value.includes(':u=') ? 'option-not-allowed' : 'value-not-allowed');
  });

  it.each([
    // separators and escapes: `;` `[x];[x]` newline-then-filter `\:` trailing `,`
    '(val-128)*1.000000+0.000000;movie=/etc/passwd', '(val-128)*1.000000+0.000000[x];[x]null', '(val-128)*1.000000+0.000000\nmovie=x', '(val-128)*1.000000+0.000000\\:x', '(val-128)*1.000000+0.000000,',
    // whitespace and invisible characters: space after/before, quote, a lone trailing \n, U+2028 (line separator)
    '(val-128)*1.000000+0.000000 ', ' (val-128)*1.000000+0.000000', '(val-128)*1.000000+0.000000"', '(val-128)*1.000000+0.000000\n', '(val-128)*1.000000+0.000000\u2028',
    // sign games, other names, functions, variables, exponent, U+0661 (Arabic-Indic digit one), empty
    '(val-128)*1.000000++0.000000', '(val-128)*-1.000000+0.000000', '(val-128)*1.0000000+0.000000', '(val-128)*1.000000+0.000000*2', '(val-127)*1.000000+0.000000',
    '(u-128)*1.000000+0.000000', '(val-128)*1.000000+st(0,1)', 'if(gt(val,1),255,0)', 'maxval', 'random(0)*255', '(val-128)*1e5+0.000000', '(val-128)*\u0661.000000+0.000000', '',
  ])('test_validateFilterScript_lutyuv_hostile_variant_rejected (%j)', (value) => {
    // Arrange: quote, comma, colon, semicolon, bracket, newline, other functions/variables, sign games, unicode digits
    const graph = `[0:v]lutyuv=y=${value}[o]`;
    // Act
    const r = validateFilterScript(graph);
    // Assert: never accepted, whatever reason the splitter reaches first
    expect(r.ok).toBe(false);
  });

  it('test_validateFilterScript_lutyuv_kind_only_on_lutyuv_y_and_hue_only_s', () => {
    // Arrange + Act + Assert: the linear kind is not a free pass for other lutyuv/hue options
    expect(reason('[0:v]lutyuv=u=(val-128)*1.000000+128.000000[o]')).toBe('option-not-allowed');
    expect(reason('[0:v]hue=h=90[o]')).toBe('option-not-allowed');
    expect(reason('[0:v]hue=s=(val-128)*1.000000+0.000000[o]')).toBe('value-not-allowed');
    expect(reason('[0:v]lutyuv=y=1.5[o]')).toBe('value-not-allowed');
  });

  it.each([
    ['C with 4 integer digits (V3, V3b)', '(val-128)*1000.000000+0.000000'],
    ['K with 4 integer digits (V3, V3c)', '(val-128)*1.000000+1000.000000'],
    ['C with 12 integer digits', '(val-128)*123456789012.000000+0.000000'],
    ['K with 12 integer digits', '(val-128)*1.000000+123456789012.000000'],
    ['K with 5 decimals (V5)', '(val-128)*1.000000+0.00000'],
    ['K with 7 decimals (V5)', '(val-128)*1.000000+0.0000000'],
    ['K with no decimals', '(val-128)*1.000000+0'],
    ['K sign is * (V6)', '(val-128)*1.000000*0.000000'],
    ['K sign is /', '(val-128)*1.000000/0.000000'],
    ['K without a sign', '(val-128)*1.0000000.000000'],
    ['C with 5 decimals', '(val-128)*1.00000+0.000000'],
  ])('test_validateFilterScript_lutyuv_constant_not_3_digits_6_decimals_or_sign_rejected (%s)', (_label, value) => {
    // Arrange: the regex is `\d{1,3}\.\d{6}[+-]\d{1,3}\.\d{6}`; each row breaks one of its bounds on one side only
    const graph = `[0:v]lutyuv=y=${value}[o]`;
    // Act + Assert
    expect(reason(graph)).toBe('value-not-allowed');
  });

  it('test_validateFilterScript_lutyuv_constant_at_3_digits_6_decimals_accepted', () => {
    // Arrange: the widest shapes the regex allows (the compiler writes at most C 2, K 383)
    const graphs = ['(val-128)*999.999999+999.999999', '(val-128)*999.999999-999.999999', '(val-128)*0.000000+0.000000'].map((v) => `[0:v]lutyuv=y=${v}[o]`);
    // Act + Assert
    expect(graphs.map((g) => validateFilterScript(g).ok)).toEqual([true, true, true]);
  });
});
