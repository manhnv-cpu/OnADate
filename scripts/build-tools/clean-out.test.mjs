// Tests for scripts/build-tools/clean-out.mjs: removes the repo's own `out/` and refuses every other path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanOut } from './clean-out.mjs';

const SCRIPT = join(import.meta.dirname, 'clean-out.mjs');

/** A fake repo root with an `out/` folder (holding a nested file) and a `src/` folder that must survive. */
function fakeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'clean-out-test-'));
  mkdirSync(join(root, 'out', 'main'), { recursive: true });
  writeFileSync(join(root, 'out', 'main', 'index.js'), 'x');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'keep.ts'), 'x');
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('test_cleanOut_default_target_removes_out_and_keeps_siblings', () => {
  // Arrange
  const repo = fakeRepo();
  try {
    // Act
    cleanOut({ repoRoot: repo.root });
    // Assert
    assert.equal(existsSync(join(repo.root, 'out')), false);
    assert.equal(existsSync(join(repo.root, 'src', 'keep.ts')), true);
  } finally { repo.done(); }
});

test('test_cleanOut_missing_out_folder_is_not_an_error', () => {
  // Arrange
  const repo = fakeRepo();
  rmSync(join(repo.root, 'out'), { recursive: true });
  try {
    // Act + Assert
    assert.doesNotThrow(() => cleanOut({ repoRoot: repo.root }));
  } finally { repo.done(); }
});

test('test_cleanOut_path_outside_repo_out_is_refused_and_nothing_is_deleted', () => {
  // Arrange
  const repo = fakeRepo();
  const outside = mkdtempSync(join(tmpdir(), 'clean-out-outside-'));
  writeFileSync(join(outside, 'precious.txt'), 'x');
  const refused = [outside, join(repo.root, 'src'), repo.root, join(repo.root, 'out', 'main'), join(repo.root, 'out', '..', 'src'), '/'];
  try {
    for (const target of refused) {
      // Act + Assert
      assert.throws(() => cleanOut({ repoRoot: repo.root, target }), /refus/i, target);
    }
    assert.equal(existsSync(join(outside, 'precious.txt')), true);
    assert.equal(existsSync(join(repo.root, 'src', 'keep.ts')), true);
    assert.equal(existsSync(join(repo.root, 'out', 'main', 'index.js')), true);
  } finally { repo.done(); rmSync(outside, { recursive: true, force: true }); }
});

test('test_cleanOut_cli_with_foreign_path_exits_non_zero_and_deletes_nothing', () => {
  // Arrange
  const outside = mkdtempSync(join(tmpdir(), 'clean-out-cli-'));
  writeFileSync(join(outside, 'precious.txt'), 'x');
  try {
    // Act
    const result = spawnSync(process.execPath, [SCRIPT, outside], { encoding: 'utf8' });
    // Assert
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /refus/i);
    assert.equal(existsSync(join(outside, 'precious.txt')), true);
  } finally { rmSync(outside, { recursive: true, force: true }); }
});
