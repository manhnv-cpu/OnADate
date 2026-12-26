// Electron-free startup checks of cli-main.ts for a CLI started straight from Electron instead of scripts/cli/beto-cli.mjs (P01 review L9 and
// the direct-run BETO_CLI_USER_DATA_DIR issue, security audit S-03). The launcher always puts `--` before the user's arguments and hands over a fresh private folder.
import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute } from 'node:path';
import { switchNames } from '../security/startup-switch-guard';

/**
 * `argv` = process.argv.slice(1): the entry file first, then what follows it. The only supported start is the launcher (scripts/cli/beto-cli.mjs),
 * which puts `--` before the user's arguments, so Electron never reads them as its own. A reason to refuse, or null. A dash argument anywhere before the
 * `--` (also one ahead of the entry file, or any when there is no `--`) is a switch Chromium or Node has already read. No JS guard can undo that (Node's
 * `--inspect` runs before the entry file); the guard only stops the run early.
 */
export function startupRefusal(argv: string[]): string | null {
  const separator = argv.indexOf('--');
  const before = separator < 0 ? argv : argv.slice(0, separator);
  const switches = before.filter((arg) => arg.startsWith('-'));
  if (switches.length > 0) return `switches before -- are not accepted: ${switchNames(switches).join(' ')}`;
  return separator < 0 ? 'start the CLI with scripts/cli/beto-cli.mjs, which puts -- before the arguments' : null;
}

/**
 * The userData folder the launcher made (`<tmp>/beto-cli-XXXXXX`, mode 0700, ours), as a real path; null for anything else. cli-main uses only such a
 * folder from the environment: Chromium writes its state there, so a value pointing at another folder must not be used.
 */
export function trustedScratchDir(value: string | undefined, tmpRoot: string): string | null {
  if (!value || !isAbsolute(value)) return null;
  try {
    const real = realpathSync(value);
    const stat = lstatSync(real);
    const mine = typeof process.getuid === 'function' ? stat.uid === process.getuid() : true;
    const private0700 = (stat.mode & 0o077) === 0;
    return stat.isDirectory() && mine && private0700 && dirname(real) === realpathSync(tmpRoot) && basename(real).startsWith('beto-cli-') ? real : null;
  } catch {
    return null;
  }
}
