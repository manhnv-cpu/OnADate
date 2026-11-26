import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPathGuard } from '../../../src/main/security/path-guard';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-guard-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function allowedDir(name = 'allowed'): string {
  const p = join(dir, name);
  mkdirSync(p);
  return p;
}

describe('pathGuard grants', () => {
  it('test_pathGuard_unknown_path_is_denied_for_read_and_write', () => {
    const guard = createPathGuard();
    expect(guard.resolveAllowed('/etc/passwd', 'read')).toBeNull();
    expect(guard.resolveAllowed('/etc/passwd', 'write')).toBeNull();
  });

  it('test_pathGuard_allowRead_allows_exactly_that_file_for_read_only', () => {
    const guard = createPathGuard();
    guard.allowRead(join(dir, 'a.mp4'));
    expect(guard.resolveAllowed(join(dir, 'a.mp4'), 'read')).toBe(join(dir, 'a.mp4'));
    expect(guard.resolveAllowed(join(dir, 'b.mp4'), 'read')).toBeNull();
  });

  it('test_pathGuard_read_grant_does_not_allow_write', () => {
    const guard = createPathGuard();
    guard.allowRead(join(dir, 'source.mp4'));
    expect(guard.resolveAllowed(join(dir, 'source.mp4'), 'write')).toBeNull();
  });

  it('test_pathGuard_allowWrite_grants_that_exact_file_for_write_and_read', () => {
    const guard = createPathGuard();
    guard.allowWrite(join(dir, 'out.mp4'));
    expect(guard.resolveAllowed(join(dir, 'out.mp4'), 'write')).toBe(join(dir, 'out.mp4'));
    expect(guard.resolveAllowed(join(dir, 'out.mp4'), 'read')).toBe(join(dir, 'out.mp4'));
    expect(guard.resolveAllowed(join(dir, 'other.mp4'), 'write')).toBeNull();
    expect(guard.resolveAllowed(`${join(dir, 'out.mp4')}.part`, 'write')).toBeNull();
  });

  it('test_pathGuard_allowReadDirectory_allows_descendants_for_read_never_write', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'sub', 'x.mp4'), 'read')).toBe(join(allowed, 'sub', 'x.mp4'));
    expect(guard.resolveAllowed(join(allowed, 'x.mp4'), 'write')).toBeNull();
    expect(guard.resolveAllowed(join(dir, 'allowed-evil', 'x.mp4'), 'read')).toBeNull();
  });

  it('test_pathGuard_clearGrants_drops_session_grants_but_keeps_app_directories', () => {
    const guard = createPathGuard();
    const cache = allowedDir('cache');
    guard.allowAppDirectory(cache);
    guard.allowRead(join(dir, 'a.mp4'));
    guard.allowWrite(join(dir, 'out.mp4'));
    guard.allowReadDirectory(allowedDir('picked'));
    guard.clearGrants();
    expect(guard.resolveAllowed(join(dir, 'a.mp4'), 'read')).toBeNull();
    expect(guard.resolveAllowed(join(dir, 'out.mp4'), 'write')).toBeNull();
    expect(guard.resolveAllowed(join(dir, 'picked', 'x'), 'read')).toBeNull();
    expect(guard.resolveAllowed(join(cache, 'thumb.jpg'), 'read')).toBe(join(cache, 'thumb.jpg'));
    expect(guard.resolveAllowed(join(cache, 'thumb.jpg'), 'write')).toBeNull();
  });

  it('test_pathGuard_relative_or_empty_path_is_denied_and_cannot_be_granted', () => {
    const guard = createPathGuard();
    expect(() => guard.allowRead('relative.mp4')).toThrow(/absolute/);
    expect(() => guard.allowWrite('relative.mp4')).toThrow(/absolute/);
    expect(guard.resolveAllowed('', 'read')).toBeNull();
    expect(guard.resolveAllowed('relative.mp4', 'read')).toBeNull();
  });

  it('test_pathGuard_nul_byte_path_is_denied', () => {
    const guard = createPathGuard();
    guard.allowReadDirectory(dir);
    expect(guard.resolveAllowed(`${dir}/a\u0000.mp4`, 'read')).toBeNull();
  });

  it('test_pathGuard_allowRead_returns_canonical_path', () => {
    const guard = createPathGuard();
    mkdirSync(join(dir, 'real'));
    symlinkSync(join(dir, 'real'), join(dir, 'alias'));
    expect(guard.allowRead(join(dir, 'alias', 'a.mp4'))).toBe(join(dir, 'real', 'a.mp4'));
  });
});

describe('pathGuard symlinks and traversal', () => {
  it('test_pathGuard_dot_dot_traversal_out_of_directory_is_denied', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(`${allowed}/../secret.txt`, 'read')).toBeNull();
  });

  it('test_pathGuard_symlink_escaping_allowed_directory_is_denied', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    const outside = join(dir, 'outside');
    mkdirSync(outside);
    writeFileSync(join(outside, 'secret.txt'), 'x');
    symlinkSync(outside, join(allowed, 'link'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'link', 'secret.txt'), 'read')).toBeNull();
  });

  it('test_pathGuard_dangling_symlink_pointing_outside_is_denied', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    const outside = join(dir, 'outside');
    mkdirSync(outside);
    symlinkSync(join(outside, 'new-file.txt'), join(allowed, 'dangling'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'dangling'), 'read')).toBeNull();
  });

  it('test_pathGuard_dangling_symlink_to_missing_directory_then_child_is_denied', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    symlinkSync(join(dir, 'outside-missing'), join(allowed, 'dangling-dir'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'dangling-dir', 'x.mp4'), 'read')).toBeNull();
  });

  it('test_pathGuard_dangling_symlink_staying_inside_allowed_directory_is_allowed', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    symlinkSync(join(allowed, 'future.mp4'), join(allowed, 'link-inside'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'link-inside'), 'read')).toBe(join(allowed, 'future.mp4'));
  });

  it('test_pathGuard_symlink_loop_fails_closed', () => {
    const guard = createPathGuard();
    const allowed = allowedDir();
    symlinkSync(join(allowed, 'b'), join(allowed, 'a'));
    symlinkSync(join(allowed, 'a'), join(allowed, 'b'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'a'), 'read')).toBeNull();
  });

  it('test_pathGuard_symlink_target_with_missing_then_dotdot_is_rejected', () => {
    // S-02: allowed/evil -> outside, allowed/L -> missing/../evil/secret.txt. `missing/..` collapses lexically to the
    // directory of L, which looks inside the allowed dir while a later open() follows `evil` out of it.
    const guard = createPathGuard();
    const allowed = allowedDir();
    const outside = join(dir, 'outside');
    mkdirSync(outside);
    writeFileSync(join(outside, 'secret.txt'), 'SECRET');
    symlinkSync(outside, join(allowed, 'evil'));
    symlinkSync('missing/../evil/secret.txt', join(allowed, 'L'));
    symlinkSync('missing/../evil/new-file.txt', join(allowed, 'W'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(join(allowed, 'evil', 'secret.txt'), 'read')).toBeNull(); // control: direct path is denied
    expect(guard.resolveAllowed(join(allowed, 'L'), 'read')).toBeNull();
    expect(guard.resolveAllowed(join(allowed, 'W'), 'write')).toBeNull();
    expect(() => guard.allowWrite(join(allowed, 'W'))).toThrow(); // cannot even be granted: fail closed
  });

  it('test_pathGuard_lexical_dot_dot_in_the_input_path_is_collapsed_before_the_symlink_walk', () => {
    // `resolve()` collapses `..` in the caller's own string; only link targets are walked component by component.
    const guard = createPathGuard();
    const allowed = allowedDir();
    mkdirSync(join(allowed, 'a'));
    guard.allowReadDirectory(allowed);
    expect(guard.resolveAllowed(`${allowed}/a/../b.mp4`, 'read')).toBe(join(allowed, 'b.mp4'));
  });

  it('test_pathGuard_isReadInput_is_true_only_for_exact_read_grants_not_dirs_or_write_grants', () => {
    // Arrange
    const guard = createPathGuard();
    const allowed = allowedDir();
    writeFileSync(join(allowed, 'in.mp4'), 'x');
    writeFileSync(join(allowed, 'out.mp4'), 'x');
    writeFileSync(join(allowed, 'other.mp4'), 'x');
    guard.allowRead(join(allowed, 'in.mp4'));
    guard.allowWrite(join(allowed, 'out.mp4'));
    // Act + Assert
    expect(guard.isReadInput(join(allowed, 'in.mp4'))).toBe(true);
    expect(guard.isReadInput(join(allowed, 'out.mp4'))).toBe(false);
    expect(guard.isReadInput(join(allowed, 'other.mp4'))).toBe(false);
    guard.allowReadDirectory(allowed);
    expect(guard.isReadInput(join(allowed, 'other.mp4'))).toBe(false); // a relink folder is not an input list
  });
});

describe('pathGuard search roots (security audit P06 S-01)', () => {
  it('test_pathGuard_search_root_is_not_a_read_grant', () => {
    // Arrange: a folder picked for the relink search
    const guard = createPathGuard();
    const picked = allowedDir('picked');
    writeFileSync(join(picked, 'a.mov'), 'x');
    // Act
    guard.allowSearchRoot(picked);
    // Assert: neither the folder nor anything in it can be read or written through the guard
    expect(guard.resolveAllowed(picked, 'read')).toBeNull();
    expect(guard.resolveAllowed(join(picked, 'a.mov'), 'read')).toBeNull();
    expect(guard.resolveAllowed(join(picked, 'a.mov'), 'write')).toBeNull();
    expect(guard.isReadInput(join(picked, 'a.mov'))).toBe(false);
  });

  it('test_pathGuard_takeSearchRoot_is_exact_and_single_use', () => {
    // Arrange
    const guard = createPathGuard();
    const picked = allowedDir('picked');
    mkdirSync(join(picked, 'sub'));
    guard.allowSearchRoot(picked);
    // Act + Assert: a sub folder and an unknown folder are not the root; the root comes out once, canonical
    expect(guard.takeSearchRoot(join(picked, 'sub'))).toBeNull();
    expect(guard.takeSearchRoot(allowedDir('other'))).toBeNull();
    expect(guard.takeSearchRoot(picked)).toBe(picked);
    expect(guard.takeSearchRoot(picked)).toBeNull();
  });

  it('test_pathGuard_takeSearchRoot_resolves_a_symlink_to_the_picked_folder', () => {
    // Arrange: the renderer names the folder through a link; the root is the canonical folder
    const guard = createPathGuard();
    const picked = allowedDir('picked');
    symlinkSync(picked, join(dir, 'link'));
    guard.allowSearchRoot(picked);
    // Act + Assert
    expect(guard.takeSearchRoot(join(dir, 'link'))).toBe(picked);
  });

  it('test_pathGuard_clearGrants_drops_search_roots', () => {
    // Arrange
    const guard = createPathGuard();
    const picked = allowedDir('picked');
    guard.allowSearchRoot(picked);
    // Act
    guard.clearGrants();
    // Assert
    expect(guard.takeSearchRoot(picked)).toBeNull();
  });
});
