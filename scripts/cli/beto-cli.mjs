// beto-cli launcher (T-109). Starts Electron on the repo build `out/main/cli.js` with `--` before the user's arguments, so a
// Chromium switch typed by the user (--remote-debugging-port, ...) is never read by Electron. Run it directly, it does not take the out/ lock:
//   node scripts/cli/beto-cli.mjs capabilities   (agents call this directly: no out/ lock, stdout/stderr are only the CLI's JSON)
//   npm run cli -- capabilities                  (same launcher; npm only adds its own banner on stdout, and it does not wait for the out/ lock)
// Exit codes: the CLI's own (0 ok, 1 domain failure, 2 usage, 130 interrupted); 2 + JSON `CLI_NOT_BUILT` when out/ is missing. Electron ended by
// SIGINT or SIGTERM (a second signal kills it before any JS runs) is also 130; a SIGHUP (terminal closed) the launcher got is 129. All three are forwarded,
// and the scratch folder is removed on each.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CLI_ENTRY = join(import.meta.dirname, '..', '..', 'out', 'main', 'cli.js');

/** Electron argv: entry file, then `--`, then everything the user typed. */
export function buildLaunch(argv, { entry = CLI_ENTRY } = {}) {
  return [entry, '--', ...argv];
}

/**
 * Electron runs as an app only when ELECTRON_RUN_AS_NODE is absent; the input object is left alone. `scratch` is the throwaway Electron
 * userData folder: the launcher makes it and removes it once Electron has exited (Chromium re-creates it while shutting down, so only
 * the parent can remove it for good). A BETO_CLI_USER_DATA_DIR already in the caller's env is never trusted.
 */
export function buildEnv(env, scratch) {
  const { ELECTRON_RUN_AS_NODE: _dropped, BETO_CLI_USER_DATA_DIR: _stale, ...rest } = env;
  return scratch === undefined ? rest : { ...rest, BETO_CLI_USER_DATA_DIR: scratch };
}

const errorLine = (code, message) => `${JSON.stringify({ code, message })}\n`;

const SIGNAL_EXIT = { SIGINT: 130, SIGTERM: 130, SIGHUP: 129 };

/**
 * The launcher's exit code for Electron's end. Electron's own code, except that a SIGHUP the launcher received turns the CLI's graceful 130 into 129;
 * when a signal ended Electron: 130 for SIGINT/SIGTERM, 129 for SIGHUP, 1 for any other. `received` = the signal the launcher itself got, if any.
 */
export function exitCodeFor(code, signal, received = null) {
  if (code === null) return SIGNAL_EXIT[signal] ?? 1;
  return code === 130 && received === 'SIGHUP' ? 129 : code;
}

/** Removes the scratch folder. An orphaned ffmpeg may still write into it for a moment (it dies of SIGPIPE on its next progress line): retry, never throw. */
export function removeScratch(dir) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // best effort: the exit code of the run matters more than a temp folder the OS purges
  }
}

export function main(argv) {
  if (!existsSync(CLI_ENTRY)) {
    process.stderr.write(errorLine('CLI_NOT_BUILT', 'out/main/cli.js is missing: run `npm run build` (or `npm run gate:release`) first'));
    return 2;
  }
  let electronPath;
  try {
    electronPath = createRequire(import.meta.url)('electron');
  } catch {
    process.stderr.write(errorLine('CLI_NOT_BUILT', 'the electron package is not installed: run `npm ci`'));
    return 2;
  }
  const scratch = mkdtempSync(join(tmpdir(), 'beto-cli-'));
  const cleanup = () => removeScratch(scratch); // the folder made on the line above; a render's temp files live inside it (cli-main.ts exportTmpRoot)
  const child = spawn(electronPath, buildLaunch(argv), { stdio: 'inherit', env: buildEnv(process.env, scratch), shell: false });
  let received = null; // the first signal the launcher got: it decides 129 or 130 when Electron cancels gracefully
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      received ??= signal;
      child.kill(signal);
    });
  }
  child.on('error', () => {
    cleanup();
    process.stderr.write(errorLine('CLI_LAUNCH_FAILED', 'the Electron binary could not be started'));
    process.exit(2);
  });
  child.on('exit', (code, signal) => {
    cleanup();
    process.exit(exitCodeFor(code, signal, received));
  });
  return null; // the exit handler decides the exit code
}

// realpath: argv[1] may reach the file through a symlink (/var -> /private/var) that import.meta.url has already resolved
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const code = main(process.argv.slice(2));
  if (code !== null) process.exit(code);
}
