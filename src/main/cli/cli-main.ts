// beto-cli entry (T-109), a second Electron main entry beside index.ts: out/main/cli.js, started by scripts/cli/beto-cli.mjs as
// `electron out/main/cli.js -- <user args>`. No BrowserWindow is created by these commands (FR-001 AC 5) and the Dock icon is hidden.
// Electron's userData goes to a throwaway folder so a BETO that is open at the same time keeps its own Chromium state; the CLI's log lines
// go to <BETO userData>/logs/cli. stdout = one JSON object, stderr = JSON error lines, exit code per cli-output.ts CLI_EXIT.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { app } from 'electron';
import { createAppInfoService } from '../app/app-info-service';
import { configureFfmpegPaths, resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { initLogger, log } from '../logging/logger';
import { errorCode } from '../jobs/error-code';
import { parseCliArgs, USAGE, USAGE_NOTE } from './cli-args';
import { runCliCapabilities } from './cli-capabilities';
import { runCliImport } from './cli-import';
import { CLI_EXIT, emitCliResult, usageResult } from './cli-output';
import type { CliResult } from './cli-output';
import { runCliValidate } from './cli-validate';

const REPO_ROOT = resolve(__dirname, '..', '..'); // out/main/cli.js -> repo root (the CLI runs from the repo build only)

app.setName('BETO');
const cliLogDir = join(app.getPath('userData'), 'logs', 'cli'); // read before the override below
// The launcher makes the throwaway userData folder and removes it after Electron has exited (Chromium re-creates it during app.exit, so this
// process cannot remove it for good). Started without the launcher, make one and remove it on exit (best effort).
const fromLauncher = process.env.BETO_CLI_USER_DATA_DIR;
const scratch = fromLauncher && isAbsolute(fromLauncher) ? fromLauncher : mkdtempSync(join(tmpdir(), 'beto-cli-'));
if (scratch !== fromLauncher) process.on('exit', () => rmSync(scratch, { recursive: true, force: true })); // the folder made on the line above
app.setPath('userData', scratch);
app.dock?.hide();

/** The user's arguments: everything after the `--` the launcher puts before them (Electron may or may not keep that `--` in argv). */
function userArgs(): string[] {
  const rest = process.argv.slice(2);
  return rest[0] === '--' ? rest.slice(1) : rest;
}

let finishing = false;
async function finish(result: CliResult): Promise<void> {
  if (finishing) return;
  finishing = true;
  try {
    await emitCliResult(result);
  } finally {
    app.exit(result.exit); // app.exit, not quit: no window, no before-quit handlers to wait for
  }
}

async function dispatch(): Promise<CliResult> {
  const parsed = parseCliArgs(userArgs());
  if (!parsed.ok) return { ...usageResult(parsed.message), out: { usage: USAGE.split('\n'), note: USAGE_NOTE } };
  const cmd = parsed.command;
  switch (cmd.name) {
    case 'capabilities':
      return runCliCapabilities(__BETO_VERSION__, () => infoService().getInfo());
    case 'validate':
      return runCliValidate(cmd);
    case 'import':
      return runCliImport(cmd);
    case 'render':
      return usageResult('render is not available in this build yet');
  }
}

function infoService(): ReturnType<typeof createAppInfoService> {
  return createAppInfoService({
    appVersion: __BETO_VERSION__,
    licensesDir: join(REPO_ROOT, 'licenses'),
    resolvePaths: () => resolveFfmpegPaths(),
    run: (binPath, args) => runProcess({ bin: 'ffmpeg', binPath, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: 256 * 1024 }).done,
  });
}

process.on('SIGINT', () => void finish({ exit: CLI_EXIT.INTERRUPTED, err: { code: 'INTERRUPTED', message: 'interrupted' } }));
process.on('SIGTERM', () => void finish({ exit: CLI_EXIT.INTERRUPTED, err: { code: 'INTERRUPTED', message: 'terminated' } }));
process.on('uncaughtException', (err) => void finish({ exit: CLI_EXIT.FAILED, err: { code: 'INTERNAL', message: `unexpected error (${errorCode(err)})` } }));
process.on('unhandledRejection', (reason) => void finish({ exit: CLI_EXIT.FAILED, err: { code: 'INTERNAL', message: `unexpected error (${errorCode(reason)})` } }));

void app.whenReady().then(async () => {
  try {
    mkdirSync(cliLogDir, { recursive: true });
    initLogger(cliLogDir);
  } catch {
    // no log folder: log lines go to stderr instead (logger.ts), the command still runs
  }
  configureFfmpegPaths({ isPackaged: false, resourcesPath: '', appPath: REPO_ROOT, env: process.env });
  const result = await dispatch();
  log.info('beto-cli done', { exit: result.exit });
  await finish(result);
});
