import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkSaveTarget } from '../../../src/main/dialog/save-target';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-save-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('saveTarget', () => {
  it('test_saveTarget_panel_path_with_extension_is_accepted_even_if_it_exists', () => {
    // Arrange: the OS panel already asked "Replace?" for exactly this name
    writeFileSync(join(dir, 'out.mp4'), 'old');
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'out.mp4'), 'mp4')).toEqual({ ok: true, path: join(dir, 'out.mp4') });
  });

  it('test_saveTarget_missing_extension_is_appended_when_the_result_is_new', () => {
    expect(checkSaveTarget(join(dir, 'out'), 'mp4')).toEqual({ ok: true, path: join(dir, 'out.mp4') });
  });

  it('test_saveTarget_appended_extension_hitting_an_existing_file_is_refused_N01', () => {
    // Arrange: the panel only checked `out`, never `out.mp4`, so no overwrite prompt was shown for it
    writeFileSync(join(dir, 'out.mp4'), 'precious');
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'out'), 'mp4')).toEqual({ ok: false, reason: 'exists' });
  });

  it('test_saveTarget_appended_extension_hitting_a_dangling_symlink_is_refused', () => {
    symlinkSync(join(dir, 'nowhere'), join(dir, 'out.mp4'));
    expect(checkSaveTarget(join(dir, 'out'), 'mp4')).toEqual({ ok: false, reason: 'exists' });
  });

  it('test_saveTarget_target_that_is_a_protected_input_is_refused', () => {
    writeFileSync(join(dir, 'source.mp4'), 'input');
    const seen: string[] = [];
    const result = checkSaveTarget(join(dir, 'source.mp4'), 'mp4', {
      isInput: (p) => {
        seen.push(p);
        return p === join(dir, 'source.mp4');
      },
    });
    expect(result).toEqual({ ok: false, reason: 'is-input' });
    expect(seen).toEqual([join(dir, 'source.mp4')]); // asked with the canonical path
  });

  it('test_saveTarget_input_check_uses_the_canonical_path_through_symlinks', () => {
    writeFileSync(join(dir, 'source.mp4'), 'input');
    symlinkSync(join(dir, 'source.mp4'), join(dir, 'alias.mp4'));
    const result = checkSaveTarget(join(dir, 'alias.mp4'), 'mp4', { isInput: (p) => p === join(dir, 'source.mp4') });
    expect(result).toEqual({ ok: false, reason: 'is-input' });
  });

  it('test_saveTarget_unresolvable_path_is_refused', () => {
    symlinkSync('missing/../escape', join(dir, 'loop.mp4'));
    expect(checkSaveTarget(join(dir, 'loop.mp4'), 'mp4')).toEqual({ ok: false, reason: 'unresolvable' });
  });

  it('test_saveTarget_project_bare_name_gets_beto_json', () => {
    expect(checkSaveTarget(join(dir, 'vlog'), 'beto.json')).toEqual({ ok: true, path: join(dir, 'vlog.beto.json') });
  });

  it('test_saveTarget_project_panel_added_json_is_converted_to_beto_json', () => {
    expect(checkSaveTarget(join(dir, 'vlog.json'), 'beto.json')).toEqual({ ok: true, path: join(dir, 'vlog.beto.json') });
  });

  it('test_saveTarget_project_converted_name_hitting_an_existing_project_is_refused_N01', () => {
    // Arrange: the panel confirmed "vlog.json" (absent); "vlog.beto.json" is another project nobody asked about
    writeFileSync(join(dir, 'vlog.beto.json'), 'precious');
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'vlog.json'), 'beto.json')).toEqual({ ok: false, reason: 'exists' });
    expect(checkSaveTarget(join(dir, 'vlog'), 'beto.json')).toEqual({ ok: false, reason: 'exists' });
  });

  it('test_saveTarget_project_existing_plain_json_is_never_the_target_after_conversion', () => {
    // Arrange: "vlog.json" is some unrelated file the user confirmed replacing; the grant must not land on it
    writeFileSync(join(dir, 'vlog.json'), 'unrelated');
    // Act
    const result = checkSaveTarget(join(dir, 'vlog.json'), 'beto.json');
    // Assert
    expect(result).toEqual({ ok: true, path: join(dir, 'vlog.beto.json') });
  });

  it('test_saveTarget_project_panel_confirmed_existing_beto_json_is_accepted', () => {
    writeFileSync(join(dir, 'vlog.beto.json'), 'old');
    expect(checkSaveTarget(join(dir, 'vlog.beto.json'), 'beto.json')).toEqual({ ok: true, path: join(dir, 'vlog.beto.json') });
  });

  it('test_saveTarget_project_trimmed_name_hitting_an_existing_project_is_refused_N01', () => {
    // Arrange: "v." and "v " are different names than "v.beto.json" for the panel's Replace prompt
    writeFileSync(join(dir, 'v.beto.json'), 'precious');
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'v.'), 'beto.json')).toEqual({ ok: false, reason: 'exists' });
    expect(checkSaveTarget(join(dir, 'v '), 'beto.json')).toEqual({ ok: false, reason: 'exists' });
    expect(checkSaveTarget(join(dir, 'v.beto.json.json'), 'beto.json')).toEqual({ ok: false, reason: 'exists' });
  });

  it('test_saveTarget_project_link_to_non_project_file_is_refused', () => {
    // Arrange: the link's name is right, its target is something else
    writeFileSync(join(dir, 'notes.txt'), 'x');
    symlinkSync(join(dir, 'notes.txt'), join(dir, 'x.beto.json'));
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'x.beto.json'), 'beto.json')).toEqual({ ok: false, reason: 'extension-mismatch' });
  });

  it('test_saveTarget_export_mp4_link_to_other_extension_is_refused', () => {
    writeFileSync(join(dir, 'notes.txt'), 'x');
    symlinkSync(join(dir, 'notes.txt'), join(dir, 'out.mp4'));
    expect(checkSaveTarget(join(dir, 'out.mp4'), 'mp4')).toEqual({ ok: false, reason: 'extension-mismatch' });
  });

  it('test_saveTarget_dangling_link_to_other_extension_is_refused', () => {
    symlinkSync(join(dir, 'nowhere.txt'), join(dir, 'out.srt'));
    expect(checkSaveTarget(join(dir, 'out.srt'), 'srt')).toEqual({ ok: false, reason: 'extension-mismatch' });
  });

  it('test_saveTarget_link_to_a_real_file_with_the_right_extension_is_accepted_for_the_link_name', () => {
    // Arrange: an alias of a project the user keeps elsewhere; Ctrl+S through it is legitimate
    writeFileSync(join(dir, 'real.beto.json'), '{}');
    symlinkSync(join(dir, 'real.beto.json'), join(dir, 'alias.beto.json'));
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'alias.beto.json'), 'beto.json')).toEqual({ ok: true, path: join(dir, 'alias.beto.json') });
  });

  it('test_saveTarget_link_to_a_media_input_named_beto_json_is_refused_by_the_extension_rule_alone', () => {
    // Arrange: no isInput callback at all (what project save passes)
    writeFileSync(join(dir, 'clip.mp4'), 'input');
    symlinkSync(join(dir, 'clip.mp4'), join(dir, 'proj.beto.json'));
    // Act + Assert
    expect(checkSaveTarget(join(dir, 'proj.beto.json'), 'beto.json')).toEqual({ ok: false, reason: 'extension-mismatch' });
  });
});
