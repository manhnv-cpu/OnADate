// Tests for scripts/cli/beto-cli.mjs: the Node launcher that starts Electron on out/main/cli.js with `--` before user args.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildEnv, buildLaunch } from './beto-cli.mjs';

const SCRIPT = join(import.meta.dirname, 'beto-cli.mjs');

test('test_betoCli_launchArgs_put_double_dash_before_user_args', () => {
  // Arrange
  const argv = ['validate', '--remote-debugging-port=9222', '--', 'x.beto.json'];
  // Act
  const args = buildLaunch(argv, { entry: '/repo/out/main/cli.js' });
  // Assert: Chromium switches in user args cannot reach Electron because they sit after `--`
  assert.deepEqual(args, ['/repo/out/main/cli.js', '--', ...argv]);
});

test('test_betoCli_missing_build_exits_2_with_json_error', () => {
  // Arrange: a copy of the launcher in a fake repo that has no out/main/cli.js
  const root = mkdtempSync(join(tmpdir(), 'beto-cli-test-'));
  try {
    mkdirSync(join(root, 'scripts', 'cli'), { recursive: true });
    copyFileSync(SCRIPT, join(root, 'scripts', 'cli', 'beto-cli.mjs'));
    // Act
    const run = spawnSync(process.execPath, [join(root, 'scripts', 'cli', 'beto-cli.mjs'), 'capabilities'], { encoding: 'utf8' });
    // Assert
    assert.equal(run.status, 2);
    const line = JSON.parse(run.stderr.trim().split('\n').at(-1) ?? '');
    assert.equal(line.code, 'CLI_NOT_BUILT');
    assert.equal(typeof line.message, 'string');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('test_betoCli_env_drops_ELECTRON_RUN_AS_NODE', () => {
  // Arrange
  const env = { PATH: '/usr/bin', ELECTRON_RUN_AS_NODE: '1', HOME: '/h' };
  // Act
  const out = buildEnv(env);
  // Assert: Electron must start as an app, not as plain Node; the input is not mutated
  assert.equal('ELECTRON_RUN_AS_NODE' in out, false);
  assert.equal(out.PATH, '/usr/bin');
  assert.equal(env.ELECTRON_RUN_AS_NODE, '1');
});

test('test_betoCli_env_hands_the_scratch_userData_dir_to_electron', () => {
  // Arrange
  const env = { PATH: '/usr/bin', BETO_CLI_USER_DATA_DIR: '/stale' };
  // Act
  const out = buildEnv(env, '/tmp/beto-cli-abc123');
  // Assert: the launcher owns the folder (it removes it after Electron is gone), so it names it; a stale value from the caller is overwritten
  assert.equal(out.BETO_CLI_USER_DATA_DIR, '/tmp/beto-cli-abc123');
  assert.equal(buildEnv(env).BETO_CLI_USER_DATA_DIR, undefined);
});
