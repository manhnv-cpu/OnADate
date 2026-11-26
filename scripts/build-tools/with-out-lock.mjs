// Runs a command while holding a lock directory, so parallel agents never rebuild `out/` under each other.
// Usage: node scripts/build-tools/with-out-lock.mjs -- <command> [args...]
// Env: BETO_OUT_LOCK_DIR (default <tmpdir>/onadate-out.lock), BETO_OUT_LOCK_TIMEOUT_MS (default 30 min),
//      BETO_OUT_LOCK_POLL_MS (default 500).
// The lock is `fs.mkdirSync` (atomic); the owner pid is written inside. A lock whose pid is dead is stale and taken over.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { constants as osConstants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const NO_PID_GRACE_MS = 10_000; // a lock dir may exist for a moment before its owner wrote the pid file
const WAIT_NOTICE_MS = 30_000;

const write = (text) => process.stderr.write(`[out-lock] ${text}\n`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function envNumber(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function pidIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM'; // exists, owned by another user
  }
}

/** The pid stored in the lock dir, or null when absent/unreadable. */
function readOwner(lockDir) {
  try {
    const pid = Number.parseInt(readFileSync(join(lockDir, 'pid'), 'utf8'), 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isStale(lockDir) {
  const pid = readOwner(lockDir);
  if (pid !== null) return !pidIsAlive(pid);
  try {
    return Date.now() - statSync(lockDir).mtimeMs > NO_PID_GRACE_MS;
  } catch {
    return false; // vanished: the next mkdir attempt will tell
  }
}

/** Moves a stale lock aside with an atomic rename (only one racer wins), then deletes it. */
function removeStale(lockDir) {
  const aside = `${lockDir}.stale-${process.pid}-${Date.now()}`;
  try {
    renameSync(lockDir, aside);
  } catch {
    return; // someone else took it over first
  }
  rmSync(aside, { recursive: true, force: true });
}

/** Waits for the lock, takes it, and returns a `release()` that is safe to call more than once. */
export async function acquireLock({ lockDir, timeoutMs, pollMs }) {
  const started = Date.now();
  let lastNotice = 0;
  for (;;) {
    try {
      mkdirSync(lockDir);
      writeFileSync(join(lockDir, 'pid'), `${process.pid}\n`);
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    if (isStale(lockDir)) {
      write(`taking over stale lock ${lockDir} (owner pid ${readOwner(lockDir) ?? 'unknown'} is gone)`);
      removeStale(lockDir);
      continue;
    }
    const waited = Date.now() - started;
    if (waited >= timeoutMs) throw new Error(`timed out after ${Math.round(waited / 1000)}s waiting for ${lockDir} (held by pid ${readOwner(lockDir) ?? 'unknown'})`);
    if (lastNotice === 0 || Date.now() - lastNotice >= WAIT_NOTICE_MS) {
      write(`waiting for ${lockDir}, held by pid ${readOwner(lockDir) ?? 'unknown'} (another build/e2e run uses out/)`);
      lastNotice = Date.now();
    }
    await sleep(pollMs);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (readOwner(lockDir) === process.pid) rmSync(lockDir, { recursive: true, force: true });
  };
}

/** Spawns the command with inherited stdio; resolves its exit code (128+n when it died from a signal). */
function runCommand(argv) {
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), { stdio: 'inherit' });
    const forward = (signal) => () => child.kill(signal);
    const handlers = ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => [signal, forward(signal)]);
    for (const [signal, handler] of handlers) process.on(signal, handler);
    const finish = (code) => {
      for (const [signal, handler] of handlers) process.off(signal, handler);
      resolve(code);
    };
    child.on('error', (err) => {
      write(`cannot start ${argv[0]}: ${err.code ?? err.name}`);
      finish(127);
    });
    child.on('close', (code, signal) => finish(signal ? 128 + (osConstants.signals[signal] ?? 0) : (code ?? 1)));
  });
}

async function main(argv) {
  const separator = argv.indexOf('--');
  const command = separator === -1 ? [] : argv.slice(separator + 1);
  if (command.length === 0) {
    write('usage: node scripts/build-tools/with-out-lock.mjs -- <command> [args...]');
    return 64;
  }
  const lockDir = process.env.BETO_OUT_LOCK_DIR || join(tmpdir(), 'onadate-out.lock');
  let release = () => {};
  // A signal while waiting (no child yet) ends the wait; while a command runs it is forwarded by runCommand.
  const abortWait = (signal) => () => process.exit(128 + (osConstants.signals[signal] ?? 0));
  const waitHandlers = ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => [signal, abortWait(signal)]);
  for (const [signal, handler] of waitHandlers) process.on(signal, handler);
  try {
    release = await acquireLock({ lockDir, timeoutMs: envNumber('BETO_OUT_LOCK_TIMEOUT_MS', 30 * 60_000), pollMs: envNumber('BETO_OUT_LOCK_POLL_MS', 500) });
    process.on('exit', release); // last resort for any exit path that skips the finally below
    for (const [signal, handler] of waitHandlers) process.off(signal, handler);
    return await runCommand(command);
  } catch (err) {
    write(err instanceof Error ? err.message : String(err));
    return 3;
  } finally {
    release();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
