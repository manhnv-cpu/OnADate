// beto-cli launcher (T-109). Starts Electron on the repo build `out/main/cli.js` with `--` before the user's arguments, so a
// Chromium switch typed by the user (--remote-debugging-port, ...) is never read by Electron. Run it directly, it does not take the out/ lock:
//   node scripts/cli/beto-cli.mjs capabilities   (agents call this directly: no out/ lock, stdout/stderr are only the CLI's JSON)
//   npm run cli -- capabilities                  (same launcher; npm only adds its own banner on stdout, and it does not wait for the out/ lock)
// Exit codes: the CLI's own (0 ok, 1 domain failure, 2 usage, 130 interrupted); 2 + JSON `CLI_NOT_BUILT` when out/ is missing.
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
  const cleanup = () => rmSync(scratch, { recursive: true, force: true }); // the folder made on the line above
  const child = spawn(electronPath, buildLaunch(argv), { stdio: 'inherit', env: buildEnv(process.env, scratch), shell: false });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', () => {
    cleanup();
    process.stderr.write(errorLine('CLI_LAUNCH_FAILED', 'the Electron binary could not be started'));
    process.exit(2);
  });
  child.on('exit', (code, signal) => {
    cleanup();
    process.exit(code ?? (signal === 'SIGINT' ? 130 : 1));
  });
  return null; // the exit handler decides the exit code
}

// realpath: argv[1] may reach the file through a symlink (/var -> /private/var) that import.meta.url has already resolved
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const code = main(process.argv.slice(2));
  if (code !== null) process.exit(code);
}
