// Tests for scripts/build-tools/with-out-lock.mjs: a lock directory that serialises runs sharing `out/`.
// Each test uses its own lock dir (BETO_OUT_LOCK_DIR) under a fresh temp folder; nothing touches the real lock or `out/`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dirname, 'with-out-lock.mjs');

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'with-out-lock-test-'));
  return { dir, lockDir: join(dir, 'lock'), at: (name) => join(dir, name), done: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Starts the wrapper around `node -e <childSource>`; resolves handles to read output and await the exit. */
function runWrapper(box, childSource, extraEnv = {}) {
  const env = { ...process.env, BETO_OUT_LOCK_DIR: box.lockDir, BETO_OUT_LOCK_POLL_MS: '25', ...extraEnv };
  const child = spawn(process.execPath, [SCRIPT, '--', process.execPath, '-e', childSource], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const exited = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, stderr })));
  return { child, exited, stderr: () => stderr };
}

async function until(predicate, what, ms = 8000) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('test_withOutLock_command_succeeds_holds_lock_with_owner_pid_then_releases', async () => {
  // Arrange: the child records whether the lock dir exists and which pid it holds.
  const box = sandbox();
  const probe = `const fs=require('fs');const d=process.env.BETO_OUT_LOCK_DIR;fs.writeFileSync(${JSON.stringify(box.at('seen'))},JSON.stringify({held:fs.existsSync(d),pid:fs.readFileSync(d+'/pid','utf8').trim(),ppid:process.ppid}))`;
  try {
    // Act
    const run = runWrapper(box, probe);
    const result = await run.exited;
    // Assert
    const seen = JSON.parse(readFileSync(box.at('seen'), 'utf8'));
    assert.equal(result.code, 0);
    assert.equal(seen.held, true);
    assert.equal(seen.pid, String(seen.ppid), 'lock dir holds the wrapper pid');
    assert.equal(existsSync(box.lockDir), false, 'lock released');
  } finally { box.done(); }
});

test('test_withOutLock_command_exits_non_zero_forwards_code_and_releases', async () => {
  // Arrange
  const box = sandbox();
  try {
    // Act
    const result = await runWrapper(box, 'process.exit(7)').exited;
    // Assert
    assert.equal(result.code, 7);
    assert.equal(existsSync(box.lockDir), false);
  } finally { box.done(); }
});

test('test_withOutLock_second_runner_waits_until_first_releases', async () => {
  // Arrange: A holds the lock until the test creates the `go` file.
  const box = sandbox();
  const holder = `const fs=require('fs');fs.writeFileSync(${JSON.stringify(box.at('a-started'))},'1');while(!fs.existsSync(${JSON.stringify(box.at('go'))}))Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20);fs.writeFileSync(${JSON.stringify(box.at('a-done'))},'1')`;
  const second = `const fs=require('fs');fs.writeFileSync(${JSON.stringify(box.at('b-started'))},String(fs.existsSync(${JSON.stringify(box.at('a-done'))})))`;
  try {
    const a = runWrapper(box, holder);
    await until(() => existsSync(box.at('a-started')), 'A to hold the lock');
    // Act: B starts while A is running.
    const b = runWrapper(box, second);
    await pause(600);
    const startedEarly = existsSync(box.at('b-started'));
    await until(() => b.stderr().includes('waiting'), 'B to print a waiting message');
    writeFileSync(box.at('go'), '1');
    const [resultA, resultB] = await Promise.all([a.exited, b.exited]);
    // Assert
    assert.equal(startedEarly, false, 'B must not start while A holds the lock');
    assert.equal(readFileSync(box.at('b-started'), 'utf8'), 'true', 'B started after A finished');
    assert.equal(resultA.code, 0);
    assert.equal(resultB.code, 0);
    assert.equal(existsSync(box.lockDir), false);
  } finally { box.done(); }
});

test('test_withOutLock_lock_owned_by_dead_pid_is_taken_over', async () => {
  // Arrange: a lock dir whose owner process has already exited.
  const box = sandbox();
  const dead = spawnSync(process.execPath, ['-e', '0']).pid;
  mkdirSync(box.lockDir);
  writeFileSync(join(box.lockDir, 'pid'), `${dead}\n`);
  try {
    // Act
    const result = await runWrapper(box, `require('fs').writeFileSync(${JSON.stringify(box.at('ran'))},'1')`).exited;
    // Assert
    assert.equal(result.code, 0);
    assert.equal(existsSync(box.at('ran')), true, 'command ran');
    assert.equal(existsSync(box.lockDir), false);
  } finally { box.done(); }
});

test('test_withOutLock_lock_held_by_live_pid_past_timeout_fails_and_keeps_the_lock', async () => {
  // Arrange: this test process is alive and owns the lock.
  const box = sandbox();
  mkdirSync(box.lockDir);
  writeFileSync(join(box.lockDir, 'pid'), `${process.pid}\n`);
  try {
    // Act
    const result = await runWrapper(box, `require('fs').writeFileSync(${JSON.stringify(box.at('ran'))},'1')`, { BETO_OUT_LOCK_TIMEOUT_MS: '300' }).exited;
    // Assert
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /timed out/i);
    assert.equal(existsSync(box.at('ran')), false, 'command must not run');
    assert.equal(readFileSync(join(box.lockDir, 'pid'), 'utf8').trim(), String(process.pid), "someone else's lock is untouched");
  } finally { box.done(); }
});

test('test_withOutLock_sigterm_while_command_runs_releases_the_lock', async () => {
  // Arrange: the child sleeps until the signal reaches it.
  const box = sandbox();
  const sleeper = `require('fs').writeFileSync(${JSON.stringify(box.at('up'))},'1');setTimeout(()=>{},60000)`;
  try {
    const run = runWrapper(box, sleeper);
    await until(() => existsSync(box.at('up')), 'the command to start');
    // Act
    run.child.kill('SIGTERM');
    const result = await run.exited;
    // Assert
    assert.notEqual(result.code, 0);
    assert.equal(existsSync(box.lockDir), false, 'lock released after SIGTERM');
  } finally { box.done(); }
});
