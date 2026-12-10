// Pure part of probe-startup-switches.mjs (T-098, audit S-02): the case table and the verdict for one observed launch.
// Source of the cases and of the accepted residual: T-096/T-097 report (owner decision A, 2026-12-09). A packaged BETO must
// refuse each switch with exit 1 and the guard line; the only pre-JS effects allowed are the measured residuals below, so a
// new effect after an Electron upgrade fails the probe. A residual that disappears is reported as info, not as a failure.
import path from 'node:path';

export const GUARD_MESSAGE = 'BETO refused command-line switches';
export const DEVTOOLS_LINE = 'DevTools listening';
export const MARKER_SCRIPT = 'marker-launcher.sh';
export const EXISTING_FILE = 'existing.txt';
export const EXISTING_CONTENT = 'probe-startup-switches: existing file, must not be rewritten\n';

const describe = (e) => (e.type === 'file' ? `file ${e.rel} (${e.size} bytes)` : `${e.type} ${e.rel}`);

/** Default residual: the switch may leave no trace at all in the case dir. */
function noEffect(diff) {
  return {
    violations: [
      ...diff.created.map((e) => `unexpected new ${describe(e)}`),
      ...diff.changed.map((c) => `unexpected change of ${c.rel} (${c.before.size} -> ${c.after.size} bytes)`),
      ...diff.removed.map((rel) => `unexpected removal of ${rel}`),
    ],
    info: [],
  };
}

/** Allows only `created` entries for which `allowed(entry)` holds; everything else stays a violation. */
function allowCreated(allowed, label) {
  return (diff) => {
    const ok = diff.created.filter(allowed);
    const rest = noEffect({ ...diff, created: diff.created.filter((e) => !allowed(e)) });
    return { violations: rest.violations, info: ok.length > 0 ? label(ok) : ['known residual not observed'] };
  };
}

const UDD_CHAIN = ['udd', 'udd/a', 'udd/a/b'];

// Marker cases (review M3): only --gpu-launcher has a stock-Electron positive control (T-096: the marker appears when JS lets
// the app live). On macOS --utility-cmd-prefix never runs the wrapper (the helper dies of SIGTRAP) and --renderer-cmd-prefix
// needs a window, so for those two a guard regression is caught by the exit code / guard line checks, not by a marker.
export const SWITCH_CASES = [
  { name: 'gpu-launcher', needs: { marker: true }, args: (c) => [`--gpu-launcher=${path.join(c.dir, MARKER_SCRIPT)}`] },
  { name: 'utility-cmd-prefix', needs: { marker: true }, args: (c) => [`--utility-cmd-prefix=${path.join(c.dir, MARKER_SCRIPT)}`] },
  { name: 'renderer-cmd-prefix', needs: { marker: true }, args: (c) => [`--renderer-cmd-prefix=${path.join(c.dir, MARKER_SCRIPT)}`] },
  { name: 'remote-debugging-port', needs: { port: true }, args: (c) => [`--remote-debugging-port=${c.port}`] },
  { name: 'remote-debugging-pipe', needs: { pipe: true }, args: () => ['--remote-debugging-pipe'] },
  {
    // T-097 residual: the log file is created, empty.
    name: 'log-file-new', needs: {}, args: (c) => ['--enable-logging', `--log-file=${path.join(c.dir, 'log.txt')}`],
    residual: allowCreated((e) => e.rel === 'log.txt' && e.type === 'file' && e.size === 0, () => ['known residual: log.txt created (0 bytes)']),
  },
  {
    // T-097 residual: an existing file is truncated to 0 bytes; any other rewrite is new.
    name: 'log-file-existing', needs: { existing: true }, args: (c) => ['--enable-logging', `--log-file=${path.join(c.dir, EXISTING_FILE)}`],
    residual: (diff) => {
      const truncated = (ch) => ch.rel === EXISTING_FILE && ch.after.type === 'file' && ch.after.size === 0;
      const rest = noEffect({ ...diff, changed: diff.changed.filter((ch) => !truncated(ch)) });
      return { violations: rest.violations, info: [diff.changed.some(truncated) ? `known residual: ${EXISTING_FILE} truncated to 0 bytes` : 'known residual not observed'] };
    },
  },
  {
    // T-097 residual: the user-data-dir chain is created (mkdir -p), with nothing inside.
    name: 'user-data-dir', needs: {}, args: (c) => [`--user-data-dir=${path.join(c.dir, 'udd', 'a', 'b')}`],
    residual: allowCreated((e) => e.type === 'dir' && UDD_CHAIN.includes(e.rel), (ok) => [`known residual: created empty dirs ${ok.map((e) => e.rel).join(', ')}`]),
  },
];

const EXCERPT_HEAD = 2;
const EXCERPT_TAIL = 2;
const EXCERPT_LINE_CHARS = 200;
/** Short, printable view of the app's stderr for a failed case (review M1): first and last lines, each cut, control chars as `?`. */
export function stderrExcerpt(stderr) {
  const lines = stderr.split('\n').map((l) => l.replace(/\p{Cc}/gu, '?').trimEnd()).filter((l) => l !== '');
  const cut = (l) => (l.length > EXCERPT_LINE_CHARS ? `${l.slice(0, EXCERPT_LINE_CHARS)}…` : l);
  if (lines.length <= EXCERPT_HEAD + 1 + EXCERPT_TAIL) return lines.map(cut);
  return [...lines.slice(0, EXCERPT_HEAD), `… ${lines.length - EXCERPT_HEAD - EXCERPT_TAIL} more lines`, ...lines.slice(-EXCERPT_TAIL)].map(cut);
}

/** Entries are `{ rel, type, size, sha }` keyed by `rel` (posix path relative to the case dir). */
export function snapshotDiff(before, after) {
  const same = (a, b) => a.type === b.type && a.size === b.size && a.sha === b.sha;
  return {
    created: [...after.values()].filter((e) => !before.has(e.rel)),
    changed: [...after.values()].filter((e) => before.has(e.rel) && !same(before.get(e.rel), e)).map((e) => ({ rel: e.rel, before: before.get(e.rel), after: e })),
    removed: [...before.keys()].filter((rel) => !after.has(rel)),
  };
}

/** Verdict for one launch. `ctx` = { dir, port } the case ran with; `obs` = { code, signal, timedOut, stderr, diff, portOpenBefore, portOpened, fd4Bytes }. */
export function evaluateCase(def, obs, ctx) {
  const violations = [];
  if (obs.timedOut) violations.push('still running at the timeout; terminated by the probe');
  if (obs.code === null || obs.code === undefined) violations.push(`signal ${obs.signal}, expected exit 1`);
  else if (obs.code !== 1) violations.push(`exit ${obs.code}, expected 1`);
  const guardLine = obs.stderr.split('\n').find((l) => l.includes(GUARD_MESSAGE));
  if (!guardLine) violations.push(`stderr lacks "${GUARD_MESSAGE}"`);
  else {
    const named = new Set(guardLine.slice(guardLine.indexOf(GUARD_MESSAGE) + GUARD_MESSAGE.length).replace(/^:/, '').trim().split(/\s+/));
    for (const name of def.args(ctx).map((a) => a.split('=')[0])) if (!named.has(name)) violations.push(`guard line does not name ${name}`);
  }
  if (def.needs.port) {
    if (obs.portOpenBefore) violations.push('port in use before launch; result inconclusive, run again');
    if (obs.portOpened) violations.push(`127.0.0.1:${ctx.port} accepted a connection`);
    if (obs.stderr.includes(DEVTOOLS_LINE)) violations.push(`stderr has "${DEVTOOLS_LINE}"`);
  }
  if (def.needs.pipe && obs.fd4Bytes > 0) violations.push(`fd4 returned ${obs.fd4Bytes} bytes`);
  const effect = (def.residual ?? noEffect)(obs.diff);
  return { violations: [...violations, ...effect.violations], info: effect.info };
}
