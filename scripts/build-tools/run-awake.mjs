// Runs a command that must not be frozen by a host sleep (long integration/e2e/perf runs, T-038): on macOS it is wrapped in
// `caffeinate -i` (no idle sleep while it runs); everywhere else, or when caffeinate is missing, it runs unchanged.
// Usage: node scripts/build-tools/run-awake.mjs -- <command> [args...]
// Env (tests only): BETO_AWAKE_PLATFORM overrides process.platform, BETO_CAFFEINATE_BIN overrides /usr/bin/caffeinate.
// The exit code of the command is propagated (128+n when it died from a signal); SIGINT/SIGTERM/SIGHUP are forwarded.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { constants as osConstants } from 'node:os';
import { pathToFileURL } from 'node:url';

const write = (text) => process.stderr.write(`[run-awake] ${text}\n`);

/** The argv to spawn: caffeinate-wrapped on darwin when the binary exists, otherwise the command itself. */
export function resolveAwakeCommand(command, { platform, caffeinateBin, exists }) {
  return platform === 'darwin' && exists(caffeinateBin) ? [caffeinateBin, '-i', ...command] : command;
}

/** Spawns argv with inherited stdio; resolves its exit code. */
function runCommand(argv) {
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), { stdio: 'inherit' });
    const handlers = ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => [signal, () => child.kill(signal)]);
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
    write('usage: node scripts/build-tools/run-awake.mjs -- <command> [args...]');
    return 64;
  }
  return runCommand(resolveAwakeCommand(command, {
    platform: process.env.BETO_AWAKE_PLATFORM || process.platform,
    caffeinateBin: process.env.BETO_CAFFEINATE_BIN || '/usr/bin/caffeinate',
    exists: existsSync,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
