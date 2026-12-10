// Installs (or rolls back to) a BETO.app: verify -> staging copy -> verify again -> old app and same-version backup moved aside -> rename -> verify -> delete the moved-aside copies.
// usage: node scripts/release/install-local-app.mjs <path-to-BETO.app> [dest]     dest default /Applications/BETO.app
//   backups live in <repo>/dist/app-backup/BETO-<version>.app, so rollback = install that folder again.
//   env BETO_SIGN_IDENTITY (40 hex) additionally pins the certificate leaf on every verification (verify-dist checks, all of them).
// Nothing is deleted before the new app is in place and verified: every rename is undone in reverse order on failure. If an undo fails too,
// the message names where each app is and the verified new app is kept as <dest>.new. A replaced build (same version) is deleted only when its CDHash
// equals its replacement's and the replacement's signature is intact (codesign --verify --deep --strict, not the verify:dist policy); otherwise it is kept as <backupDir>/BETO-<version>-replaced-<UTC>.app. Leftover `<dest>.old`, `<dest>.new` or `<backupDir>/*.old`
// from an earlier failed run are never overwritten: the run is refused and they are named. A folder at a backup name must be a BETO bundle.
// exit 0 installed, 1 refused or failed, 2 invalid input, 3 permission denied (try ~/Applications/BETO.app).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSafeVersion, isSha1Identity } from './run-electron-builder.mjs';
import { verifyDist } from './verify-dist.mjs';
import { parseCdHash, sysTool } from './verify-dist-rules.mjs';

const BUNDLE_ID = 'vn.beto.editor';
const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const plistString = (xml, key) => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(xml)?.[1];

/** CFBundleShortVersionString of an XML Info.plist, or null when absent or not a safe `x.y.z[-tag]` (it becomes a file name). */
export function readBundleVersion(xml) {
  const v = plistString(xml, 'CFBundleShortVersionString');
  return v !== undefined && isSafeVersion(v) ? v : null;
}

function readInfo(app) {
  try {
    const xml = readFileSync(path.join(app, 'Contents', 'Info.plist'), 'utf8');
    return { id: plistString(xml, 'CFBundleIdentifier'), version: readBundleVersion(xml) };
  } catch {
    return null;
  }
}

const drop = (p) => rmSync(p, { recursive: true, force: true });
const denied = (e) => e?.code === 'EPERM' || e?.code === 'EACCES';
/** Same directory on disk: realpath resolves symlinks and (native) the real case on APFS; falls back to the resolved path for a missing one. */
const samePath = (a, b) => { try { return realpathSync.native(a) === realpathSync.native(b); } catch { return path.resolve(a) === path.resolve(b); } };
/** codesign flags of the signature-integrity check: --deep --strict also catch a resource changed inside a nested framework (plain `--verify` does not). */
export const INTACT_ARGS = ['--verify', '--deep', '--strict'];
/** Only exit status 0 is "intact"; 1, any other code and a spawn error (status null) are not. */
export const intactFromStatus = (status) => status === 0;
const errText = (e) => (e instanceof Error ? e.message : String(e));

/** Undoes the renames in reverse order; returns what could not be moved back, as `<where it is> (belongs at <where>)`. */
function undoMoves(moves, rename) {
  const stuck = [];
  for (const [from, to] of [...moves].reverse()) {
    try { rename(to, from); } catch { stuck.push(`${to} (belongs at ${from})`); }
  }
  return stuck;
}

/** Returns { code, message, version, backup }. Only `dest`, `dest.installing`, `dest.old` and files inside `backupDir` are ever touched. */
export function installApp({ src, dest, backupDir }, { isRunning, verifySource, copy, rename, remove = drop, cdhash = () => null, intact = () => false }) {
  const stop = (code, message) => ({ code, message, version: null, backup: null });
  if (isRunning()) return stop(1, 'BETO is running: quit it first (nothing changed)');
  if (path.basename(dest) !== 'BETO.app') return stop(2, `dest must end in BETO.app, got ${dest}`);
  const staging = `${dest}.installing`;
  if (samePath(src, staging)) return stop(2, `${src} is the staging path of this install; pass the real build (nothing changed)`);
  const srcInfo = readInfo(src);
  if (srcInfo === null || srcInfo.id !== BUNDLE_ID || srcInfo.version === null) return stop(2, `${src} is not a ${BUNDLE_ID} bundle with a safe version`);
  const old = existsSync(dest) ? readInfo(dest) : undefined;
  if (old === null || (old !== undefined && (old.id !== BUNDLE_ID || old.version === null))) return stop(2, `${dest} exists but is not a ${BUNDLE_ID} bundle with a safe version (nothing changed)`);
  if (!verifySource(src)) return stop(1, `${src} failed verification (nothing changed)`);

  const backup = old === undefined ? null : path.join(backupDir, `BETO-${old.version}.app`);
  const backupHere = backup !== null && existsSync(backup);
  const sameBackup = backupHere && samePath(backup, src); // reinstalling the same version from its own backup
  if (sameBackup && srcInfo.version !== old.version) return stop(2, `${src} does not match its version ${srcInfo.version} (installed ${old.version}); fix the folder name (nothing changed)`);
  const kept = backupHere && !sameBackup ? readInfo(backup) : srcInfo; // a backup that is about to be replaced must be a BETO bundle
  if (kept === null || kept.id !== BUNDLE_ID || kept.version === null) return stop(2, `${backup} exists but is not a ${BUNDLE_ID} bundle with a safe version; move it away (nothing changed)`);
  const stale = [`${dest}.old`, `${dest}.new`, ...(existsSync(backupDir) ? readdirSync(backupDir).filter((n) => n.endsWith('.old')).map((n) => path.join(backupDir, n)) : [])].filter((x) => existsSync(x));
  if (stale.length > 0) return stop(1, `${stale.join(', ')} left over from an earlier failed install: check it, move it away, run again (nothing changed)`);

  const moves = []; // [from, to] renames done so far
  const move = (from, to) => { rename(from, to); moves.push([from, to]); };
  try {
    remove(staging); // a killed earlier run may have left it; copying into it would merge stale files
    copy(src, staging);
    if (!verifySource(staging)) { remove(staging); return stop(1, 'staging copy failed verification (nothing changed)'); }
    if (isRunning()) { remove(staging); return stop(1, 'BETO is running (started during the copy): quit it first (nothing changed)'); }
    if (old !== undefined && sameBackup) {
      move(dest, `${dest}.old`);
    } else if (old !== undefined) {
      mkdirSync(backupDir, { recursive: true });
      if (existsSync(backup)) move(backup, `${backup}.old`);
      move(dest, backup);
    }
    move(staging, dest);
    if (!verifySource(dest)) throw new Error('installed copy failed verification');
  } catch (e) {
    const stuck = undoMoves(moves, rename);
    const hint = denied(e) ? ' - macOS refused; retry with dest ~/Applications/BETO.app (do not grant App Management to a terminal)' : '';
    let tail = '';
    if (stuck.length === 0) { // nothing of value is left in staging: the new app failed or never got moved
      try { remove(staging); } catch (x) { tail = `. Old app is back in place, but ${staging} could not be deleted (${errText(x)}); the next install removes it`; }
    } else {
      let at = staging;
      if (existsSync(staging)) { try { rename(staging, `${dest}.new`); at = `${dest}.new`; } catch { /* stays at staging */ } } // `.new` is refused by the next run, `.installing` would be deleted
      tail = `. Restore failed too: ${stuck.join('; ')}${existsSync(at) ? `; verified new app kept at ${at}` : ''}`;
    }
    return stop(denied(e) ? 3 : 1, `install failed: ${errText(e)}${tail}${hint}`);
  }
  // same build = equal known CDHash AND the copy that stays has an intact signature (an equal hash does not prove a resource was left unmodified).
  // Signature integrity only, not verifySource: an older build may fail today's verify:dist rules and must still be recognised as the same build.
  const sameBuild = (x, y) => { try { const h = cdhash(x); return h !== null && h === cdhash(y) && intact(y); } catch { return false; } };
  const notes = [];
  for (const [, to] of moves.filter(([, t]) => t.endsWith('.old'))) { // the build that was replaced: deleted only when it is the same build as its replacement and that replacement verifies
    try {
      if (sameBuild(to, to.slice(0, -4))) { remove(to); continue; }
      const keep = path.join(backupDir, `BETO-${old.version}-replaced-${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}.app`);
      rename(to, keep);
      notes.push(`replaced build kept at ${keep}`);
    } catch { notes.push(`could not clean up ${to}: check it, then move or delete it by hand`); }
  }
  const message = notes.length > 0 ? `installed; ${notes.join('; ')}` : '';
  return { code: 0, message, version: srcInfo.version, backup: old !== undefined && !sameBackup ? backup : null };
}

/** `run` is injectable so a test can script the tool results. */
export function realDeps(env, out, run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', shell: false })) {
  return {
    isRunning: () => run(sysTool('pgrep'), ['-x', 'BETO']).status !== 1, // 1 = no such process; a pgrep that cannot start counts as running
    verifySource: (app) => { const code = verifyDist(app, env); out(`[install-verify] exit ${code}`); return code === 0; }, // every verify:dist check, leaf pin included when BETO_SIGN_IDENTITY is set
    copy: (from, to) => { const r = run(sysTool('ditto'), [from, to]); if (r.status !== 0) throw Object.assign(new Error(`ditto exit ${r.status} ${(r.stderr ?? '').trim()}`), { code: /not permitted|denied/i.test(r.stderr ?? '') ? 'EPERM' : 'EIO' }); },
    intact: (app) => intactFromStatus(run(sysTool('codesign'), [...INTACT_ARGS, app]).status),
    cdhash: (app) => { const r = run(sysTool('codesign'), ['-dvvv', app]); return r.status === 0 ? parseCdHash(r.stderr ?? '') : null; },
    rename: renameSync,
  };
}

export function main(argv, env = process.env, out = (s) => process.stdout.write(`${s}\n`)) {
  if (argv.length < 1 || argv.length > 2 || (env.BETO_SIGN_IDENTITY ?? '') !== '' && !isSha1Identity(env.BETO_SIGN_IDENTITY)) {
    process.stderr.write('usage: install-local-app.mjs <path-to-BETO.app> [dest]   (BETO_SIGN_IDENTITY must be 40 hex or empty)\n');
    return 2;
  }
  const dest = path.resolve(argv[1] ?? '/Applications/BETO.app');
  const r = installApp({ src: path.resolve(argv[0]), dest, backupDir: path.join(REPO_ROOT, 'dist', 'app-backup') }, realDeps(env, out));
  if (r.message !== '') process.stderr.write(`${r.message}\n`);
  if (r.code !== 0) return r.code;
  out(`[install] ${r.version} -> ${dest}; backup ${r.backup ?? 'none'}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
