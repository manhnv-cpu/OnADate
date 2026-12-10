// S-01 for the leading-gap filters of an audio clip (T-065): `adelay=delays=<N>S:all=1` (closed kind `adelay-samples`) then `asetpts=expr=N/SR/TB`.
// `aresample` keeps only `osr=48000` (the first fix's `async` / `first_pts` are gone: S-03). The kind is `^[1-9]\d{0,8}S$`: digits and one `S`.
import { describe, expect, it } from 'vitest';
import { FILTER_OPTION_SCHEMA } from '@shared/export-compiler/filter-option-schema';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';

const reason = (g: string): string | undefined => {
  const r = validateFilterScript(g);
  return r.ok ? undefined : (r.error.details as { reason?: string } | undefined)?.reason;
};
const delay = (value: string): string => `[0:a]adelay=delays=${value}:all=1[o]`;

describe('validateFilterScript audio leading gap', () => {
  it('test_validateFilterScript_adelay_in_samples_with_asetpts_n_sr_tb_accepted', () => {
    // Arrange: what audio-chain.ts writes for a clip at 7.2333 s
    const graph = '[0:a]aresample=osr=48000,adelay=delays=347200S:all=1,asetpts=expr=N/SR/TB[a0]';
    // Act + Assert
    expect(validateFilterScript(graph)).toEqual({ ok: true, data: {} });
  });

  it.each(['1S', '9S', '48000S', '172800000S', '999999999S'])('test_validateFilterScript_adelay_samples_%s_accepted', (value) => {
    // Arrange + Act + Assert: 1..9 digits, no leading zero, the S suffix
    expect(validateFilterScript(delay(value)).ok).toBe(true);
  });

  const hostile: [string, string][] = [
    ['zero', '0S'], ['negative', '-1S'], ['lower-case suffix (ms in ffmpeg)', '1s'], ['bare number (ms in ffmpeg)', '1'], ['per-channel list', '1S|2S'],
    ['escaped colon', '1S\\:x'], ['exponent', '1e3S'], ['fullwidth digit', '１S'], ['10 digits', '1234567890S'], ['leading zero', '01S'],
    ['trailing space', '1S '], ['leading space', ' 1S'], ['quoted', "'1S'"], ['seconds suffix', '7.2s'], ['decimal', '1.5S'], ['trailing newline', '1S\n'],
    ['U+2028', '1S '], ['empty', ''], ['only the suffix', 'S'], ['two suffixes', '1SS'], ['expression', '1S+1S'], ['kind name', 'adelay-samples'], ['comma', '1S,2S'],
  ];
  it.each(hostile)('test_validateFilterScript_adelay_samples_hostile_%s_rejected', (_label, value) => {
    // Arrange + Act + Assert: never accepted, whatever reason the splitter reaches first
    expect(validateFilterScript(delay(value)).ok).toBe(false);
  });

  it('test_validateFilterScript_adelay_other_options_and_all_values_rejected', () => {
    // Arrange + Act + Assert: only `delays` (samples) and `all=1`; `all` is what stops a per-channel delay list
    expect(reason('[0:a]adelay=delays=1S:all=0[o]')).toBe('value-not-allowed');
    expect(reason('[0:a]adelay=delays=1S:all=2[o]')).toBe('value-not-allowed');
    expect(reason('[0:a]adelay=delays=1S:all=1:x=1[o]')).toBe('option-not-allowed');
    expect(reason('[0:a]adelay=1S[o]')).toBe('option-not-allowed');
  });

  it('test_validateFilterScript_asetpts_expression_only_pts_startpts_or_n_sr_tb', () => {
    // Arrange + Act + Assert
    expect(validateFilterScript('[0:a]asetpts=expr=PTS-STARTPTS[o]').ok).toBe(true);
    expect(validateFilterScript('[0:a]asetpts=expr=N/SR/TB[o]').ok).toBe(true);
    for (const value of ['N/SR/TB/2', 'N/SR', 'N/SR/TB+1', "'N/SR/TB'", 'n/sr/tb', 'N/SR/TB ', 'PTS', 'N*SR/TB', 'st(0,1)']) {
      expect(reason(`[0:a]asetpts=expr=${value}[o]`)).toBe('value-not-allowed');
    }
  });

  it('test_validateFilterScript_aresample_only_osr_48000_async_and_first_pts_are_gone', () => {
    // Arrange + Act + Assert
    expect(validateFilterScript('[0:a]aresample=osr=48000[o]')).toEqual({ ok: true, data: {} });
    for (const value of ['44100', '48000.0', '0', '999999999', '-48000', "'48000'", '48000 ']) expect(reason(`[0:a]aresample=osr=${value}[o]`)).toBe('value-not-allowed');
    for (const option of ['async=1', 'first_pts=-347200', 'min_comp=0', 'out_sample_rate=48000']) expect(reason(`[0:a]aresample=${option}[o]`)).toBe('option-not-allowed');
  });

  it('test_validateFilterScript_adelay_samples_is_a_closed_kind_with_one_user_of_it', () => {
    // Arrange + Act: which schema options use the kind
    const users = Object.entries(FILTER_OPTION_SCHEMA).flatMap(([filter, options]) => Object.entries(options).filter(([, kind]) => kind === 'adelay-samples').map(([option]) => `${filter}.${option}`));
    // Assert
    expect(users).toEqual(['adelay.delays']);
  });
});
