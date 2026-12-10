#!/usr/bin/env node
// verify:dist - checks a built or installed BETO.app (AC-034 bundle, AC-035; phase 13b, audit S-01/S-05/S-07, R-05/R-06).
// usage: node scripts/release/verify-dist.mjs <path-to-BETO.app>      env BETO_SIGN_IDENTITY = SHA-1 (40 hex) of the signing cert, empty = ad-hoc
// Checks incl. app-icon (Resources icon == build/icon.icns, T-076).
// Prints `[<check>] exit <n>` per check (`[codesign-leaf-pin] skip` without an identity); violations go to stderr.
// exit 0 all checks pass, 1 a check failed, 2 usage / invalid input.
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSha1Identity } from './run-electron-builder.mjs';
import { REFERENCE_ICON, checkAppIcon, checkEntitlements, checkNestedMacho, readBinary } from './verify-dist-checks.mjs';
import { evaluateAsarLayout, evaluateFuses, evaluateIdentity, evaluateInfoPlist, hasQuarantine, sysTool } from './verify-dist-rules.mjs';

export * from './verify-dist-rules.mjs';
export { checkAppIcon, checkEntitlements, checkNestedMacho } from './verify-dist-checks.mjs';

const SCRIPTS = import.meta.dirname;
const LICENCE_FILES = ['licenses/ffmpeg/LGPL-2.1.txt', 'licenses/ffmpeg/SOURCE.md', 'licenses/ffmpeg/ffmpeg-configure.txt', 'licenses/fonts/OFL-1.1.txt'];

/** Runs a system tool; a tool that cannot start gives status 127 and the spawn error as stderr, so it fails closed. */
export const realRun = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: false, ...opts });
  return { status: r.status ?? 127, stdout: r.stdout ?? '', stderr: r.stderr ?? r.error?.message ?? '' };
};
const defaultIo = { run: realRun, out: (s) => process.stdout.write(`${s}\n`), err: (s) => process.stderr.write(`${s}\n`) };
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('DYLD_')));
const fromRun = (r) => ({ violations: r.status === 0 ? [] : [`exit ${r.status} ${(r.stderr || r.stdout).trim()}`] });

export function verifyDist(app, env, io = defaultIo) {
  const identity = env.BETO_SIGN_IDENTITY ?? '';
  if (identity !== '' && !isSha1Identity(identity)) { io.err('BETO_SIGN_IDENTITY must be 40 hex chars (the certificate SHA-1) or empty'); return 2; }
  if (!existsSync(app) || !statSync(app).isDirectory()) { io.err(`not a directory: ${app}`); return 2; }
  const run = io.run;
  const resources = path.join(app, 'Contents', 'Resources');
  const node = (script, target) => fromRun(run(process.execPath, [path.join(SCRIPTS, '..', 'ffmpeg', script), target], { env: cleanEnv() }));
  const checks = [
    ['codesign-verify', () => fromRun(run(sysTool('codesign'), ['--verify', '--deep', '--strict', '--verbose=2', app]))],
    ['codesign-identity', () => { const r = run(sysTool('codesign'), ['-dvv', app]); return { violations: r.status === 0 ? evaluateIdentity({ text: `${r.stdout}\n${r.stderr}`, identityExpected: identity !== '' }) : fromRun(r).violations }; }],
    ['codesign-leaf-pin', () => (identity === '' ? 'skip' : fromRun(run(sysTool('codesign'), ['--verify', '--deep', '--strict', `-R=certificate leaf = H"${identity}"`, app])))],
    ['nested-macho', () => checkNestedMacho(app, run)],
    ['entitlements', () => checkEntitlements(app, run)],
    ['info-plist', () => { const r = run(sysTool('plutil'), ['-convert', 'json', '-o', '-', path.join(app, 'Contents', 'Info.plist')]); return { violations: r.status === 0 ? evaluateInfoPlist(JSON.parse(r.stdout)) : fromRun(r).violations }; }],
    ['app-icon', () => checkAppIcon(app, run, io.iconReference ?? REFERENCE_ICON)],
    ['asar-layout', () => ({ violations: evaluateAsarLayout({ hasAsar: existsSync(path.join(resources, 'app.asar')), hasAppDir: existsSync(path.join(resources, 'app')), hasDefaultAppAsar: existsSync(path.join(resources, 'default_app.asar')) }) })],
    ['fuses', () => ({ violations: evaluateFuses(readBinary(path.join(app, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Electron Framework'))) })],
    ['quarantine', () => { const r = run(sysTool('xattr'), ['-r', '-l', app]); return { violations: r.status !== 0 ? fromRun(r).violations : hasQuarantine(r.stdout) ? ['com.apple.quarantine present'] : [] }; }],
    ['licence-files', () => ({ violations: LICENCE_FILES.filter((f) => !existsSync(path.join(resources, f))).map((f) => `missing Resources/${f}`) })],
    ['no-update-feed', () => ({ violations: existsSync(path.join(resources, 'app-update.yml')) ? ['Resources/app-update.yml exists'] : [] })],
    ['check-ffmpeg-buildconf', () => node('check-ffmpeg-buildconf.mjs', path.join(resources, 'bin', 'ffmpeg'))],
    ['check-macho-bundle', () => node('check-macho-bundle.mjs', resources)],
  ];
  let code = 0;
  for (const [name, check] of checks) {
    let result;
    try { result = check(); } catch (e) { result = { violations: [e instanceof Error ? e.message : String(e)] }; }
    if (result === 'skip') { io.out(`[${name}] skip`); continue; }
    for (const line of result.info ?? []) io.out(`[${name}] ${line}`);
    for (const v of result.violations) io.err(`[${name}] ${v}`);
    io.out(`[${name}] exit ${result.violations.length === 0 ? 0 : 1}`);
    if (result.violations.length > 0) code = 1;
  }
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1) { process.stderr.write('usage: verify-dist.mjs <path-to-BETO.app>\n'); process.exitCode = 2; }
  else process.exitCode = verifyDist(path.resolve(args[0]), process.env);
}
