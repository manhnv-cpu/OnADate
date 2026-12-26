// beto-cli entry (T-109), a second Electron main entry beside index.ts: out/main/cli.js, started by scripts/cli/beto-cli.mjs as
// `electron out/main/cli.js -- <user args>`. capabilities / validate / import create no BrowserWindow; `render` makes one never-shown window, and only
// for a project with text or subtitles (cli-raster-host.ts, FR-001 AC 5); the Dock icon is hidden. Electron's userData goes to a throwaway folder so a BETO
// that is open at the same time keeps its own Chromium state; the CLI's log lines go to <BETO logs>/cli (BETO_USER_DATA_DIR honoured like the app).
// stdout = one JSON object (render: JSON lines), stderr = JSON error lines, exit code per cli-output.ts CLI_EXIT.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { app, BrowserWindow, powerSaveBlocker } from 'electron';
import { createAppInfoService } from '../app/app-info-service';
import { createCountingBlocker } from '../export/export-power-blocker';
import { configureFfmpegPaths, resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { initLogger, log } from '../logging/logger';
import { errorCode } from '../jobs/error-code';
import { appPaths } from '../paths/app-paths';
import { parseCliArgs, USAGE, USAGE_NOTE } from './cli-args';
import type { CliCommand } from './cli-args';
import { runCliCapabilities } from './cli-capabilities';
import { runCliImport } from './cli-import';
import { CLI_EXIT, emitCliResult, usageResult, writeErrorLine, writeJsonLine } from './cli-output';
import type { CliResult } from './cli-output';
import { cliRasterDiag, declareCliRasterScheme, rasterizeInHiddenWindow } from './cli-raster-host';
import { runCliRender } from './cli-render';
import { startupRefusal, trustedScratchDir } from './cli-startup-guard';
import { runCliValidate } from './cli-validate';

const REPO_ROOT = resolve(__dirname, '..', '..'); // out/main/cli.js -> repo root (the CLI runs from the repo build only)
let exportTmpRoot = tmpdir(); // where `render` makes its temp folder; set below

// Not started by the launcher (no `--`), or a switch before it (also one ahead of this file): Chromium/Electron has already read it. Fail closed, like index.ts does.
const refusal = startupRefusal(process.argv.slice(1));
if (refusal !== null) {
  try {
    writeErrorLine('USAGE', refusal);
  } finally {
    app.exit(CLI_EXIT.USAGE);
  }
} else {
  app.setName('BETO');
  const cliLogDir = join(appPaths().userData, 'logs', 'cli'); // read before the override below; BETO_USER_DATA_DIR is honoured like the app does
  // The launcher makes the throwaway userData folder and removes it after Electron has exited (Chromium re-creates it during app.exit, so this process
  // cannot remove it for good). Only a folder the launcher could have made is used (cli-startup-guard.ts); otherwise make one and remove it on exit.
  const fromLauncher = trustedScratchDir(process.env.BETO_CLI_USER_DATA_DIR, tmpdir());
  exportTmpRoot = fromLauncher ?? tmpdir(); // inside the launcher's folder, a render's temp files go with it on every exit, a second signal's included
  const scratch = fromLauncher ?? mkdtempSync(join(tmpdir(), 'beto-cli-'));
  if (fromLauncher === null) process.on('exit', () => rmSync(scratch, { recursive: true, force: true })); // the folder made on the line above
  app.setPath('userData', scratch);
  app.dock?.hide();
  declareCliRasterScheme(); // before ready: the hidden raster page is served from app://, like the app's own page
  app.on('window-all-closed', () => undefined); // Electron quits when the last window closes unless someone listens: the hidden raster window must not end the run
  void app.whenReady().then(() => run(cliLogDir));
}

/** The user's arguments: everything after the `--` the launcher puts before them (Electron may or may not keep that `--` in argv). */
function userArgs(): string[] {
  const rest = process.argv.slice(2);
  return rest[0] === '--' ? rest.slice(1) : rest;
}

const abortRender = new AbortController();
let rendering = false;
let finishing = false;
async function finish(result: CliResult): Promise<void> {
  if (finishing) return;
  finishing = true;
  try {
    if (__TEST_HOOKS__) {
      const { windowsCreated, everShown } = cliRasterDiag();
      const visibleWindows = BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length + (everShown ? 1 : 0);
      writeJsonLine(process.stderr, { type: 'diag', windowsCreated, visibleWindows }); // test builds only: the golden test reads it
    }
    await emitCliResult(result);
  } finally {
    app.exit(result.exit); // app.exit, not quit: no before-quit handlers to wait for
  }
}

async function renderCommand(cmd: Extract<CliCommand, { name: 'render' }>): Promise<CliResult> {
  rendering = true;
  const exit = await runCliRender(cmd, {
    rasterize: rasterizeInHiddenWindow,
    tmpRoot: exportTmpRoot,
    out: process.stdout,
    err: process.stderr,
    resolvePaths: () => resolveFfmpegPaths(),
    blocker: createCountingBlocker(powerSaveBlocker),
    log,
    signal: abortRender.signal,
  });
  return { exit }; // runCliRender wrote its own lines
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
      return renderCommand(cmd);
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

/** First signal during `render`: cancel the job (runCliRender prints JOB_CANCELLED, exit 130). A signal outside `render`: leave now. A second signal never gets here (Chromium has reset its handler, so it ends Electron natively). */
let signals = 0;
function onSignal(): void {
  signals += 1;
  if (rendering && signals === 1) abortRender.abort();
  else void finish({ exit: CLI_EXIT.INTERRUPTED, err: { code: 'INTERRUPTED', message: 'interrupted' } });
}
// SIGINT and SIGTERM never reach a Node `process.on('SIGINT')` handler in Electron's main process: Chromium takes them and starts a graceful quit
// (exit 0, no JSON). That quit is what `before-quit` sees. Nothing else in the CLI calls app.quit (it ends with app.exit), so any `before-quit` is a signal.
app.on('before-quit', (event) => {
  event.preventDefault();
  onSignal();
});
process.on('uncaughtException', (err) => void finish({ exit: CLI_EXIT.FAILED, err: { code: 'INTERNAL', message: `unexpected error (${errorCode(err)})` } }));
process.on('unhandledRejection', (reason) => void finish({ exit: CLI_EXIT.FAILED, err: { code: 'INTERNAL', message: `unexpected error (${errorCode(reason)})` } }));

async function run(cliLogDir: string): Promise<void> {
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
}
