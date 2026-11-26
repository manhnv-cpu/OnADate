import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findTestHookLeaks } from '../../support/assert-no-test-hooks';

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'beto-hooks-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('assertNoTestHooks', () => {
  it('test_assertNoTestHooks_clean_build_output_returns_no_leaks', () => {
    mkdirSync(join(dir, 'main'));
    writeFileSync(join(dir, 'main', 'index.js'), 'console.log("hello")');
    expect(findTestHookLeaks(dir)).toEqual([]);
  });

  it.each(['window.__betoTest = {}', 'globalThis.__betoMainTest = {}', 'if (__TEST_HOOKS__) {}'])(
    'test_assertNoTestHooks_leaked_marker_%#_is_reported_with_file',
    (code) => {
      mkdirSync(join(dir, 'renderer', 'assets'), { recursive: true });
      const file = join(dir, 'renderer', 'assets', 'index.js');
      writeFileSync(file, code);
      expect(findTestHookLeaks(dir)).toEqual([file]);
    },
  );

  it('test_assertNoTestHooks_missing_directory_throws_so_ci_cannot_pass_without_a_build', () => {
    expect(() => findTestHookLeaks(join(dir, 'does-not-exist'))).toThrow(/build output/);
  });
});
