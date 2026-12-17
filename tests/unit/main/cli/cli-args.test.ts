// beto-cli argument parsing (node:util parseArgs, strict). Pure: argv and a cwd in, a typed command or a usage message out.
import { describe, expect, it } from 'vitest';
import { parseCliArgs, USAGE, USAGE_NOTE } from '../../../../src/main/cli/cli-args';

const CWD = '/work/dir';

describe('cliArgs', () => {
  it('test_cliArgs_unknown_option_returns_usage_error', () => {
    // Act
    const r = parseCliArgs(['validate', 'p.beto.json', '--frobnicate'], CWD);
    const unknownCommand = parseCliArgs(['explode'], CWD);
    const none = parseCliArgs([], CWD);
    // Assert
    expect(r).toMatchObject({ ok: false });
    expect(unknownCommand).toMatchObject({ ok: false });
    expect(none).toMatchObject({ ok: false });
    expect(r.ok ? '' : r.message).toContain('--frobnicate');
  });

  it('test_cliArgs_capabilities_takes_no_arguments', () => {
    // Act + Assert
    expect(parseCliArgs(['capabilities'], CWD)).toEqual({ ok: true, command: { name: 'capabilities' } });
    expect(parseCliArgs(['capabilities', 'extra'], CWD).ok).toBe(false);
  });

  it('test_cliArgs_validate_needs_exactly_one_project', () => {
    // Act + Assert
    expect(parseCliArgs(['validate', 'a.beto.json'], CWD)).toEqual({ ok: true, command: { name: 'validate', project: '/work/dir/a.beto.json' } });
    expect(parseCliArgs(['validate'], CWD).ok).toBe(false);
    expect(parseCliArgs(['validate', 'a', 'b'], CWD).ok).toBe(false);
  });

  it('test_cliArgs_render_parses_preset_quality_burn', () => {
    // Act
    const burn = parseCliArgs(['render', 'p.beto.json', 'out.mp4', '--preset', 'vertical1080', '--quality', '2', '--burn-subtitles'], CWD);
    const noBurn = parseCliArgs(['render', 'p.beto.json', 'out.mp4', '--preset', '720p', '--quality', '0'], CWD);
    // Assert: absent --burn-subtitles = false
    expect(burn).toEqual({ ok: true, command: { name: 'render', project: '/work/dir/p.beto.json', output: '/work/dir/out.mp4', presetId: 'vertical1080', quality: 2, burnSubtitles: true } });
    expect(noBurn).toMatchObject({ ok: true, command: { presetId: '720p', quality: 0, burnSubtitles: false } });
  });

  it('test_cliArgs_render_rejects_missing_preset_bad_quality_and_wrong_positional_count', () => {
    // Act + Assert
    expect(parseCliArgs(['render', 'p', 'o.mp4', '--quality', '1'], CWD).ok).toBe(false);
    expect(parseCliArgs(['render', 'p', 'o.mp4', '--preset', '720p'], CWD).ok).toBe(false);
    expect(parseCliArgs(['render', 'p', 'o.mp4', '--preset', '720p', '--quality', '3'], CWD).ok).toBe(false);
    expect(parseCliArgs(['render', 'p', '--preset', '720p', '--quality', '1'], CWD).ok).toBe(false);
  });

  it('test_cliArgs_import_requires_project_and_at_least_one_file', () => {
    // Act
    const ok = parseCliArgs(['import', 'a.mp4', 'b.mov', '--project', 'p.beto.json', '--aspect', '9:16', '--fps', '60'], CWD);
    // Assert
    expect(ok).toEqual({ ok: true, command: { name: 'import', files: ['/work/dir/a.mp4', '/work/dir/b.mov'], project: '/work/dir/p.beto.json', aspect: '9:16', fps: 60 } });
    expect(parseCliArgs(['import', 'a.mp4'], CWD).ok).toBe(false);
    expect(parseCliArgs(['import', '--project', 'p.beto.json'], CWD).ok).toBe(false);
  });

  it('test_cliArgs_import_fps_stays_absent_unless_given_and_rejects_other_values', () => {
    // Act
    const absent = parseCliArgs(['import', 'a.mp4', '--project', 'p.beto.json'], CWD);
    const given = parseCliArgs(['import', 'a.mp4', '--project', 'p.beto.json', '--fps', '30'], CWD);
    // Assert: "not passed" and "30" differ, so the import command can refuse an explicit --fps on an existing project
    expect(absent).toEqual({ ok: true, command: { name: 'import', files: ['/work/dir/a.mp4'], project: '/work/dir/p.beto.json' } });
    expect(given).toMatchObject({ ok: true, command: { fps: 30 } });
    expect(parseCliArgs(['import', 'a.mp4', '--project', 'p.beto.json', '--fps', '24'], CWD).ok).toBe(false);
  });

  it('test_cliArgs_usage_lines_are_one_command_each_and_the_agent_hint_is_a_separate_note', () => {
    // Assert: a parser reading the stdout `usage` array gets only command grammar lines
    expect(USAGE.split('\n').every((line) => /^beto-cli (capabilities|validate|import|render)\b/.test(line))).toBe(true);
    // Assert: `npm run cli` used to hold the out/ lock; agents call the launcher directly (no lock, stdout/stderr are only the CLI's JSON)
    expect(USAGE_NOTE).toContain('node scripts/cli/beto-cli.mjs');
    expect(USAGE_NOTE).toMatch(/out\/ lock/);
  });

  it('test_cliArgs_relative_paths_become_absolute_against_cwd', () => {
    // Act
    const r = parseCliArgs(['import', './in/a.mp4', '../up/b.mp4', '/abs/c.mp4', '--project', 'sub/p.beto.json'], CWD);
    // Assert
    expect(r).toMatchObject({ ok: true, command: { files: ['/work/dir/in/a.mp4', '/work/up/b.mp4', '/abs/c.mp4'], project: '/work/dir/sub/p.beto.json' } });
  });

  it('test_cliArgs_double_dash_ends_options_so_a_dashed_file_name_is_a_file', () => {
    // Act
    const r = parseCliArgs(['validate', '--', '--weird.beto.json'], CWD);
    // Assert
    expect(r).toEqual({ ok: true, command: { name: 'validate', project: '/work/dir/--weird.beto.json' } });
  });
});
