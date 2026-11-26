// Tests for scripts/build-tools/run-awake.mjs: runs a command under `caffeinate -i` on macOS so a host sleep cannot
// freeze a long test run (T-038), and runs it unchanged elsewhere. Each test uses its own temp folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveAwakeCommand } from './run-awake.mjs';

const SCRIPT = join(import.meta.dirname, 'run-awake.mjs');

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'run-awake-test-'));
  return { dir, at: (name) => join(dir, name), done: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A stand-in for /usr/bin/caffeinate: records its argv, then runs the wrapped command like the real one. */
function fakeCaffeinate(box) {
  const bin = box.at('fake-caffeinate');
  writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$@" > '${box.at('caffeinate-argv')}'\nshift\nexec "$@"\n`);
  chmodSync(bin, 0o755);
  return bin;
}

function runWrapper(env, command) {
  const child = spawn(process.execPath, [SCRIPT, '--', ...command], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const exited = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, stderr })));
  return { child, exited };
}

async function until(predicate, what, ms = 8000) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('test_runAwake_resolve_on_darwin_with_caffeinate_prefixes_caffeinate_i', () => {
  // Arrange + Act
  const argv = resolveAwakeCommand(['npm', 'run', 'x'], { platform: 'darwin', caffeinateBin: '/usr/bin/caffeinate', exists: () => true });
  // Assert
  assert.deepEqual(argv, ['/usr/bin/caffeinate', '-i', 'npm', 'run', 'x']);
});

test('test_runAwake_resolve_on_linux_returns_command_unchanged', () => {
  // Arrange + Act
  const argv = resolveAwakeCommand(['npm', 'run', 'x'], { platform: 'linux', caffeinateBin: '/usr/bin/caffeinate', exists: () => true });
  // Assert
  assert.deepEqual(argv, ['npm', 'run', 'x']);
});

test('test_runAwake_resolve_on_darwin_without_caffeinate_binary_returns_command_unchanged', () => {
  // Arrange + Act
  const argv = resolveAwakeCommand(['npm', 'run', 'x'], { platform: 'darwin', caffeinateBin: '/nope/caffeinate', exists: () => false });
  // Assert
  assert.deepEqual(argv, ['npm', 'run', 'x']);
});

test('test_runAwake_darwin_runs_the_command_through_caffeinate_i_and_forwards_args', async () => {
  // Arrange
  const box = sandbox();
  try {
    const env = { BETO_AWAKE_PLATFORM: 'darwin', BETO_CAFFEINATE_BIN: fakeCaffeinate(box) };
    // Act
    const result = await runWrapper(env, [process.execPath, '-e', `require('fs').writeFileSync(${JSON.stringify(box.at('ran'))},process.argv.slice(1).join(','))`, 'a', 'b']).exited;
    // Assert
    assert.equal(result.code, 0);
    assert.deepEqual(readFileSync(box.at('caffeinate-argv'), 'utf8').split('\n').slice(0, 2), ['-i', process.execPath]);
    assert.equal(readFileSync(box.at('ran'), 'utf8'), 'a,b');
  } finally { box.done(); }
});

test('test_runAwake_command_exits_non_zero_forwards_the_exit_code', async () => {
  // Arrange + Act
  const result = await runWrapper({ BETO_AWAKE_PLATFORM: 'linux' }, [process.execPath, '-e', 'process.exit(7)']).exited;
  // Assert
  assert.equal(result.code, 7);
});

test('test_runAwake_command_not_found_exits_127_with_a_message', async () => {
  // Arrange + Act
  const result = await runWrapper({ BETO_AWAKE_PLATFORM: 'linux' }, ['definitely-not-a-command-xyz']).exited;
  // Assert
  assert.equal(result.code, 127);
  assert.match(result.stderr, /cannot start/);
});

test('test_runAwake_without_a_command_prints_usage_and_exits_64', async () => {
  // Arrange + Act
  const result = await runWrapper({ BETO_AWAKE_PLATFORM: 'linux' }, []).exited;
  // Assert
  assert.equal(result.code, 64);
  assert.match(result.stderr, /usage/i);
});

for (const platform of ['linux', 'darwin']) {
  test(`test_runAwake_${platform}_sigterm_reaches_the_command_and_exits_143`, { skip: platform === 'darwin' && !existsSync('/usr/bin/caffeinate') }, async () => {
    // Arrange: the command records its pid, then waits; darwin uses the real caffeinate when present
    const box = sandbox();
    const sleeper = `require('fs').writeFileSync(${JSON.stringify(box.at('pid'))},String(process.pid));setTimeout(()=>{},60000)`;
    try {
      const run = runWrapper({ BETO_AWAKE_PLATFORM: platform }, [process.execPath, '-e', sleeper]);
      await until(() => existsSync(box.at('pid')) && readFileSync(box.at('pid'), 'utf8') !== '', 'the command to start');
      const pid = Number(readFileSync(box.at('pid'), 'utf8'));
      // Act
      run.child.kill('SIGTERM');
      const result = await run.exited;
      // Assert
      assert.equal(result.code, 143);
      await until(() => !alive(pid), 'the command to be gone');
    } finally { box.done(); }
  });
}
