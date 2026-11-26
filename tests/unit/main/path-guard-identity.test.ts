// T-021 (audit S-02/S-03, review T-020 M2): the "is this file an input?" decision is by file identity (dev:ino), not by string.
import { existsSync, linkSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkSaveTarget } from '../../../src/main/dialog/save-target';
import { createPathGuard } from '../../../src/main/security/path-guard';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-guard-id-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string): string => {
  const p = join(dir, name);
  writeFileSync(p, 'x');
  return p;
};
// APFS (the shipped platform) is case-insensitive and normalisation-insensitive; a CI volume that is not cannot show aliasing.
const { caseInsensitive, normalisationInsensitive } = (() => {
  const probeDir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-guard-probe-')));
  try {
    writeFileSync(join(probeDir, 'Probe.tmp'), 'x');
    writeFileSync(join(probeDir, '\u00e9probe.tmp'), 'x');
    return { caseInsensitive: existsSync(join(probeDir, 'probe.TMP')), normalisationInsensitive: existsSync(join(probeDir, 'e\u0301probe.tmp')) };
  } finally {
    rmSync(probeDir, { recursive: true, force: true });
  }
})();

describe('pathGuard isReadInput by identity', () => {
  it.skipIf(!caseInsensitive)('test_pathGuard_isReadInput_case_variant_of_granted_file_is_an_input', () => {
    // Arrange
    const guard = createPathGuard();
    guard.allowRead(file('clip.mp4'));
    // Act + Assert
    expect(guard.isReadInput(join(dir, 'CLIP.MP4'))).toBe(true);
  });

  it.skipIf(!normalisationInsensitive)('test_pathGuard_isReadInput_nfc_name_against_nfd_imported_file_is_an_input', () => {
    // Arrange: imported name is NFD, the export target is typed NFC
    const guard = createPathGuard();
    guard.allowRead(file('cafe\u0301.mp4'));
    // Act + Assert
    expect(guard.isReadInput(join(dir, 'caf\u00e9.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_hard_link_of_granted_file_is_an_input', () => {
    // Arrange
    const guard = createPathGuard();
    const source = file('clip.mp4');
    linkSync(source, join(dir, 'hard.mp4'));
    guard.allowRead(source);
    // Act + Assert
    expect(guard.isReadInput(join(dir, 'hard.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_symlink_to_granted_file_is_an_input', () => {
    const guard = createPathGuard();
    const source = file('clip.mp4');
    symlinkSync(source, join(dir, 'alias.mp4'));
    guard.allowRead(source);
    expect(guard.isReadInput(join(dir, 'alias.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_hard_link_made_after_the_grant_is_still_an_input', () => {
    const guard = createPathGuard();
    const source = file('clip.mp4');
    guard.allowRead(source);
    linkSync(source, join(dir, 'late-hard.mp4'));
    expect(guard.isReadInput(join(dir, 'late-hard.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_granted_file_renamed_after_the_grant_is_still_an_input_by_identity', () => {
    // Arrange: the identity recorded at grant time follows the inode
    const guard = createPathGuard();
    const source = file('clip.mp4');
    guard.allowRead(source);
    renameSync(source, join(dir, 'moved.mp4'));
    // Act + Assert
    expect(guard.isReadInput(join(dir, 'moved.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_file_replaced_at_granted_path_is_still_an_input_by_path', () => {
    // Arrange: the project reads by path, so whatever sits at the granted path now is the input
    const guard = createPathGuard();
    const source = file('clip.mp4');
    guard.allowRead(source);
    rmSync(source);
    file('clip.mp4');
    expect(guard.isReadInput(source)).toBe(true);
  });

  it('test_pathGuard_isReadInput_nonexistent_target_is_not_an_input_even_when_the_string_was_granted', () => {
    const guard = createPathGuard();
    guard.allowRead(join(dir, 'never-created.mp4'));
    expect(guard.isReadInput(join(dir, 'never-created.mp4'))).toBe(false);
    expect(guard.isReadInput(join(dir, 'other-missing.mp4'))).toBe(false);
  });

  it('test_pathGuard_isReadInput_granted_path_created_after_the_grant_is_an_input_once_it_exists', () => {
    const guard = createPathGuard();
    const later = join(dir, 'later.mp4');
    guard.allowRead(later);
    file('later.mp4');
    expect(guard.isReadInput(later)).toBe(true);
    linkSync(later, join(dir, 'later-hard.mp4'));
    expect(guard.isReadInput(join(dir, 'later-hard.mp4'))).toBe(true);
  });

  it('test_pathGuard_isReadInput_unrelated_file_with_similar_name_is_not_an_input', () => {
    const guard = createPathGuard();
    guard.allowRead(file('clip.mp4'));
    expect(guard.isReadInput(file('clip2.mp4'))).toBe(false);
    expect(guard.isReadInput(file('clip.mp4.copy'))).toBe(false);
  });

  it('test_pathGuard_isReadInput_clearGrants_forgets_recorded_identities', () => {
    const guard = createPathGuard();
    const source = file('clip.mp4');
    linkSync(source, join(dir, 'hard.mp4'));
    guard.allowRead(source);
    guard.clearGrants();
    expect(guard.isReadInput(join(dir, 'hard.mp4'))).toBe(false);
    expect(guard.isReadInput(source)).toBe(false);
  });
});

describe('pathGuard grant ordering (S-03)', () => {
  it('test_pathGuard_isReadInput_write_granted_first_then_read_granted_is_an_input', () => {
    // Arrange: export to out.mp4 (write grant), later the user imports out.mp4 to re-edit
    const guard = createPathGuard();
    const out = file('out.mp4');
    guard.allowWrite(out);
    expect(guard.isReadInput(out)).toBe(false); // a plain export target is not an input
    // Act
    guard.allowRead(out);
    // Assert: P08's re-check at export:start would refuse; the write grant itself is untouched
    expect(guard.isReadInput(out)).toBe(true);
    expect(guard.resolveAllowed(out, 'write')).toBe(out);
  });

  it('test_pathGuard_isReadInput_read_granted_first_then_write_granted_stays_an_input', () => {
    const guard = createPathGuard();
    const out = file('out.mp4');
    guard.allowRead(out);
    guard.allowWrite(out);
    expect(guard.isReadInput(out)).toBe(true);
  });
});

describe('checkSaveTarget with the identity-based isInput', () => {
  it.skipIf(!caseInsensitive)('test_saveTarget_case_variant_of_imported_source_is_refused_as_input', () => {
    const guard = createPathGuard();
    guard.allowRead(file('clip.mp4'));
    const result = checkSaveTarget(join(dir, 'CLIP.MP4'), 'mp4', { isInput: guard.isReadInput });
    expect(result).toEqual({ ok: false, reason: 'is-input' });
  });

  it.skipIf(!normalisationInsensitive)('test_saveTarget_nfc_name_of_nfd_imported_source_is_refused_as_input', () => {
    const guard = createPathGuard();
    guard.allowRead(file('cafe\u0301.mp4'));
    const result = checkSaveTarget(join(dir, 'caf\u00e9.mp4'), 'mp4', { isInput: guard.isReadInput });
    expect(result).toEqual({ ok: false, reason: 'is-input' });
  });

  it('test_saveTarget_hard_link_of_imported_source_is_refused_as_input', () => {
    const guard = createPathGuard();
    const source = file('clip.mp4');
    linkSync(source, join(dir, 'hard.mp4'));
    guard.allowRead(source);
    expect(checkSaveTarget(join(dir, 'hard.mp4'), 'mp4', { isInput: guard.isReadInput })).toEqual({ ok: false, reason: 'is-input' });
  });

  it('test_saveTarget_new_name_next_to_imported_source_is_still_granted_and_other_checks_stay', () => {
    const guard = createPathGuard();
    guard.allowRead(file('clip.mp4'));
    expect(checkSaveTarget(join(dir, 'fresh.mp4'), 'mp4', { isInput: guard.isReadInput })).toEqual({ ok: true, path: join(dir, 'fresh.mp4') });
    expect(checkSaveTarget(join(dir, 'fresh.txt'), 'mp4', { isInput: guard.isReadInput })).toMatchObject({ ok: true });
    file('taken.mp4');
    expect(checkSaveTarget(join(dir, 'taken'), 'mp4', { isInput: guard.isReadInput })).toEqual({ ok: false, reason: 'exists' });
  });
});
