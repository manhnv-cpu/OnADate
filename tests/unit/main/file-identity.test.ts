import { linkSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fileIdentity, isInputIdentity, sameFileIdentity } from '../../../src/main/security/file-identity';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-identity-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string, body = 'x'): string => {
  const p = join(dir, name);
  writeFileSync(p, body);
  return p;
};

describe('fileIdentity', () => {
  it('test_fileIdentity_existing_file_returns_dev_ino_key_stable_across_calls', () => {
    // Arrange
    const a = file('a.mp4');
    // Act
    const first = fileIdentity(a);
    // Assert
    expect(first).toMatch(/^\d+:\d+$/);
    expect(fileIdentity(a)).toBe(first);
  });

  it('test_fileIdentity_missing_or_unusable_path_returns_null', () => {
    expect(fileIdentity(join(dir, 'missing.mp4'))).toBeNull();
    expect(fileIdentity(join(dir, 'missing', 'deeper.mp4'))).toBeNull();
    expect(fileIdentity('relative.mp4')).toBeNull();
    expect(fileIdentity('')).toBeNull();
    expect(fileIdentity(`${dir}/a\u0000.mp4`)).toBeNull();
  });

  it('test_fileIdentity_two_distinct_files_get_distinct_identities', () => {
    expect(fileIdentity(file('a.mp4'))).not.toBe(fileIdentity(file('b.mp4')));
  });

  it('test_fileIdentity_hard_link_and_symlink_share_the_identity_of_the_file', () => {
    // Arrange
    const a = file('a.mp4');
    linkSync(a, join(dir, 'hard.mp4'));
    symlinkSync(a, join(dir, 'soft.mp4'));
    // Act + Assert
    expect(fileIdentity(join(dir, 'hard.mp4'))).toBe(fileIdentity(a));
    expect(fileIdentity(join(dir, 'soft.mp4'))).toBe(fileIdentity(a));
  });

  it('test_fileIdentity_dangling_symlink_returns_null', () => {
    symlinkSync(join(dir, 'nowhere.mp4'), join(dir, 'dangling.mp4'));
    expect(fileIdentity(join(dir, 'dangling.mp4'))).toBeNull();
  });
});

describe('sameFileIdentity / isInputIdentity', () => {
  it('test_sameFileIdentity_hard_link_is_same_other_file_is_not', () => {
    const a = file('a.mp4');
    linkSync(a, join(dir, 'hard.mp4'));
    expect(sameFileIdentity(a, join(dir, 'hard.mp4'))).toBe(true);
    expect(sameFileIdentity(a, file('b.mp4'))).toBe(false);
  });

  it('test_sameFileIdentity_a_missing_side_is_never_the_same_even_when_both_are_missing', () => {
    const a = file('a.mp4');
    expect(sameFileIdentity(a, join(dir, 'missing.mp4'))).toBe(false);
    expect(sameFileIdentity(join(dir, 'm1.mp4'), join(dir, 'm1.mp4'))).toBe(false);
  });

  it('test_isInputIdentity_output_that_is_a_hard_link_of_any_input_is_refused', () => {
    // Arrange
    const inA = file('in-a.mp4');
    const inB = file('in-b.mp4');
    linkSync(inB, join(dir, 'out.mp4'));
    // Act + Assert
    expect(isInputIdentity(join(dir, 'out.mp4'), [inA, inB])).toBe(true);
    expect(isInputIdentity(file('fresh.mp4'), [inA, inB])).toBe(false);
  });

  it('test_isInputIdentity_missing_output_or_empty_inputs_is_false_and_unreadable_inputs_are_skipped', () => {
    const inA = file('in-a.mp4');
    expect(isInputIdentity(join(dir, 'not-yet.mp4'), [inA])).toBe(false);
    expect(isInputIdentity(inA, [])).toBe(false);
    expect(isInputIdentity(inA, [join(dir, 'gone.mp4'), inA])).toBe(true);
  });
});
