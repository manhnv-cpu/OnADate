// Audit 2026-12-08 S-02/R-01, owner Q-E: a packaged BETO refuses EVERY command-line element that starts with `-` (Chromium and
// Electron switches such as --renderer-cmd-prefix, --gpu-launcher or --remote-debugging-port run code or open a debug port).
// No fixed denylist: Chromium has hundreds of switches. The one exception is the `-psn_<n>_<n>` process serial number older
// macOS adds on Finder launch. The dev build is unchanged. Electron-free (pattern of renderer-url.ts) so unit tests can import it.
// Input: process.argv.slice(1).
const MAC_PROCESS_SERIAL = /^-psn_/;

export function blockedStartupSwitches(isPackaged: boolean, argv: string[]): string[] {
  if (!isPackaged) return [];
  return argv.filter((arg) => arg.startsWith('-') && !MAC_PROCESS_SERIAL.test(arg));
}

// Leading dashes, then name characters only; stops at the first other character (`=`, `:`, `/`, ESC, newline...), max 64 chars.
const SAFE_SWITCH_NAME = /^-{1,2}[A-Za-z0-9_-]*/;
const MAX_NAME_LENGTH = 64;

/** Printable switch names for stderr (review L1): never a value, a path or a control character (log forging, terminal escapes). */
export function switchNames(blocked: string[]): string[] {
  return blocked.map((arg) => (SAFE_SWITCH_NAME.exec(arg)?.[0] ?? '-').slice(0, MAX_NAME_LENGTH));
}
