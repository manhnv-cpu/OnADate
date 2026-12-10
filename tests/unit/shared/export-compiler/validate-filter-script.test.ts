// S-01 (audit T-014): every filter graph the compiler emits is checked against a closed schema before anything is spawned.
import { describe, expect, it } from 'vitest';
import { FILTER_OPTION_SCHEMA } from '@shared/export-compiler/filter-option-schema';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';

const reason = (g: string): string | undefined => {
  const r = validateFilterScript(g);
  return r.ok ? undefined : (r.error.details as { reason?: string } | undefined)?.reason;
};

describe('validateFilterScript', () => {
  it('test_compileExport_option_name_with_slash_prefix_is_rejected', () => {
    // Arrange: `/w=<file>` would make scale read its option value from a file
    const graph = '[0:v]scale=/w=/etc/passwd[o]';
    // Act
    const r = validateFilterScript(graph);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'option-not-allowed' } } });
  });

  it('test_validateFilterScript_unknown_option_stats_file_rejected', () => {
    expect(reason('[0:v]scale=w=1:stats_file=x[o]')).toBe('option-not-allowed');
  });

  it('test_validateFilterScript_positional_value_rejected', () => {
    expect(reason('[0:v]scale=1920:1080[o]')).toBe('option-not-allowed');
  });

  it.each(['[0:v]format=pix_fmts=/tmp/x[o]', '[0:v]setpts=expr=while(1,1)[o]', '[0:v]scale=w=1e3:h=2[o]', '[0:v]fps=fps=30;rm[o]'])(
    'test_validateFilterScript_string_value_outside_enum_rejected (%s)',
    (graph) => {
      expect(['value-not-allowed', 'filter-not-allowed']).toContain(reason(graph));
    },
  );

  it('test_validateFilterScript_setpts_expression_outside_enum_is_value_not_allowed', () => {
    expect(reason('[0:v]setpts=expr=while(1,1)[o]')).toBe('value-not-allowed');
    expect(reason('[0:v]format=pix_fmts=/tmp/x[o]')).toBe('value-not-allowed');
  });

  it.each(['ssim', 'aevalsrc', 'sine', 'testsrc2', 'pan', 'movie', 'metadata'])('test_validateFilterScript_test_only_filter_%s_rejected', (name) => {
    expect(reason(`[0:v][1:v]${name}=stats_file=x[o]`)).toBe('filter-not-allowed');
  });

  it('test_validateFilterScript_clip_chain_of_phase_08_accepted', () => {
    // Arrange: the per-clip chain of the phase file, with and without the even-size guard
    const chain = (extra: string): string =>
      `[0:v]setpts=expr=PTS-STARTPTS,fps=fps=30,scale=w=1920:h=1080:force_original_aspect_ratio=decrease${extra},pad=w=1920:h=1080:x=(ow-iw)/2:y=(oh-ih)/2,format=pix_fmts=yuv420p,setsar=sar=1[c0]`;
    // Act + Assert
    expect(validateFilterScript(chain(''))).toEqual({ ok: true, data: {} });
    expect(validateFilterScript(chain(':force_divisible_by=2'))).toEqual({ ok: true, data: {} });
  });

  it('test_validateFilterScript_fps_eof_action_pass_accepted_other_values_rejected', () => {
    // Arrange + Act + Assert: only the literal the compiler writes is allowed for eof_action
    expect(validateFilterScript('[0:v]fps=fps=30:eof_action=pass[o]')).toEqual({ ok: true, data: {} });
    expect(reason('[0:v]fps=fps=30:eof_action=round[o]')).toBe('value-not-allowed');
    expect(reason('[0:v]fps=fps=30:eof_action=/tmp/x[o]')).toBe('value-not-allowed');
  });

  it('test_validateFilterScript_fps_start_time_number_accepted_text_rejected', () => {
    // Arrange + Act + Assert: start_time is a plain number; an expression or a path is not
    expect(validateFilterScript('[0:v]fps=fps=30:start_time=0.016666:eof_action=pass,trim=end_frame=120,setpts=expr=PTS-STARTPTS[o]')).toEqual({ ok: true, data: {} });
    expect(reason('[0:v]trim=end_frame=n[o]')).toBe('value-not-allowed');
    expect(reason('[0:v]trim=start=1[o]')).toBe('option-not-allowed');
    expect(reason('[0:v]fps=fps=30:start_time=t+1[o]')).toBe('value-not-allowed');
    expect(reason('[0:v]fps=fps=30:start_time=/tmp/x[o]')).toBe('value-not-allowed');
  });

  it('test_validateFilterScript_joined_statements_with_multi_input_filters_accepted', () => {
    // Arrange: a gap source, a concat and an overlay of two tracks, then audio mix
    const graph = [
      'color=c=black:s=1920x1080:r=30:d=1.5[g0]',
      '[g0][c1]concat=n=2:v=1:a=0[t0]',
      '[t0][t1]overlay=x=0:y=0:format=auto[o]',
      '[0:a]asetpts=expr=PTS-STARTPTS,aresample=osr=48000,adelay=delays=72000S:all=1,asetpts=expr=N/SR/TB[a0]',
      '[a0][a1]amix=inputs=2:normalize=0:duration=longest,apad,atrim=end=12.5[aout]',
    ].join(';');
    // Act + Assert
    expect(validateFilterScript(graph)).toEqual({ ok: true, data: {} });
  });

  it.each(['[0:v:0]null[o]', '[0 :v]null[o]', '[Out]null[o]', '[a/b]null[o]', '[0:v]null[]'])('test_validateFilterScript_label_%s_rejected', (graph) => {
    expect(['label-not-allowed', 'filter-not-allowed']).toContain(reason(graph));
  });

  it('test_validateFilterScript_label_with_path_chars_is_label_not_allowed', () => {
    expect(reason('[0:v]null[../x]')).toBe('label-not-allowed');
    expect(reason('[/etc/passwd]null[o]')).toBe('label-not-allowed');
  });

  it('test_validateFilterScript_quote_or_backslash_escape_in_value_rejected', () => {
    expect(reason("[0:v]format=pix_fmts='yuv420p'[o]")).toBe('value-not-allowed');
    expect(reason('[0:v]format=pix_fmts=yuv420p\\:x[o]')).toBe('value-not-allowed');
  });

  it.each(['', ';', '[0:v][o]'])('test_validateFilterScript_empty_or_filterless_graph_%j_rejected', (graph) => {
    expect(validateFilterScript(graph).ok).toBe(false);
  });

  it('test_validateFilterScript_empty_or_kind_name_value_rejected_for_every_schema_option', () => {
    // Arrange: every filter.option of the closed schema, with the values a fail-open `kind.includes(value)` would let through (L-01)
    const values = ['', 'number', 'size', 'lutyuv-linear', 'adelay-samples'];
    const graphs = Object.entries(FILTER_OPTION_SCHEMA).flatMap(([filter, options]) => Object.keys(options).flatMap((option) => values.map((v) => `[0:v]${filter}=${option}=${v}[o]`)));
    // Act
    const accepted = graphs.filter((g) => validateFilterScript(g).ok);
    // Assert
    expect(graphs.length).toBeGreaterThan(0);
    expect(accepted).toEqual([]);
  });

  it('test_validateFilterScript_enum_option_equal_to_kind_name_rejected', () => {
    // Arrange: a kind name is never itself an allowed literal of an enum option
    const graph = '[0:v]format=pix_fmts=lutyuv-linear[o]';
    // Act + Assert
    expect(reason(graph)).toBe('value-not-allowed');
    expect(reason('[0:v]pad=w=1:h=1:x=lutyuv-linear:y=(oh-ih)/2[o]')).toBe('value-not-allowed');
  });
});
