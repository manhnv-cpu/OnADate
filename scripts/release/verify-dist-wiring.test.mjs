// verify-dist wiring (review M1): real fs fixture + scripted `run`. A failing tool result must reach the exit code, one
// check at a time, and every system tool must be called by absolute path (audit S-05). No macOS, no real bundle needed.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FUSE_SENTINEL, realRun, verifyDist } from './verify-dist.mjs';

const HASH = 'A1B2C3D4E5F60718293A4B5C6D7E8F9012345678';
const MACHO = Buffer.from('cffaedfe00000000', 'hex');
const LICENCES = ['licenses/ffmpeg/LGPL-2.1.txt', 'licenses/ffmpeg/SOURCE.md', 'licenses/ffmpeg/ffmpeg-configure.txt', 'licenses/fonts/OFL-1.1.txt'];
const PLIST = JSON.stringify({ CFBundleIdentifier: 'vn.beto.editor', LSMinimumSystemVersion: '13.0', CFBundleIconFile: 'icon.icns', ElectronAsarIntegrity: { 'Resources/app.asar': { algorithm: 'SHA256' } } });
const CHECKS = ['codesign-verify', 'codesign-identity', 'nested-macho', 'entitlements', 'info-plist', 'app-icon', 'asar-layout', 'fuses', 'quarantine', 'licence-files', 'no-update-feed', 'check-ffmpeg-buildconf', 'check-macho-bundle'];
const ICON = Buffer.from('icns-fixture-bytes-A');
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** A bundle that passes every check: 25 Mach-O files (7 dylibs), good fuse wire, licences, asar. `skip` leaves files out, `extra` adds them. */
function bundle({ skip = [], extra = [], fuses = '010011001' } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-dist-wiring-'));
  dirs.push(root);
  const app = path.join(root, 'BETO.app');
  const put = (rel, data) => {
    if (skip.includes(rel)) return;
    mkdirSync(path.dirname(path.join(app, rel)), { recursive: true });
    writeFileSync(path.join(app, rel), data);
  };
  const wire = Buffer.concat([MACHO, Buffer.from(FUSE_SENTINEL), Buffer.from([1, fuses.length]), Buffer.from(fuses, 'ascii')]);
  put('Contents/Resources/app.asar', 'asar');
  put('Contents/Resources/icon.icns', ICON);
  for (const f of LICENCES) put(`Contents/Resources/${f}`, 'text');
  for (let i = 0; i < 7; i += 1) put(`Contents/Resources/lib/lib${i}.dylib`, MACHO);
  put('Contents/Resources/bin/ffmpeg', MACHO);
  put('Contents/Frameworks/Electron Framework.framework/Electron Framework', wire);
  for (let i = 0; i < 16; i += 1) put(`Contents/Frameworks/extra${i}.so`, MACHO);
  for (const rel of extra) put(`Contents/Resources/${rel}`, 'x');
  return app;
}

const ok = (stdout = '', stderr = '') => ({ status: 0, stdout, stderr });
const tool = (cmd, name) => cmd === `/usr/bin/${name}`;
const goodRun = (identity = false) => (cmd, args) => {
  if (cmd === process.execPath) return ok();
  if (tool(cmd, 'plutil')) return ok(PLIST);
  if (tool(cmd, 'codesign') && args.includes('-dvv') && args.length === 2) return ok('', `Identifier=vn.beto.editor\n${identity ? 'Authority=Dev' : 'Signature=adhoc'}\n`);
  return ok();
};
const failWhen = (match, result = { status: 1, stdout: '', stderr: 'boom' }, base = goodRun()) => (cmd, args) => (match(cmd, args) ? result : base(cmd, args));

function referenceIcon(app) {
  const file = path.join(path.dirname(app), 'reference-icon.icns');
  writeFileSync(file, ICON);
  return file;
}
function exec(app, run, env = {}) {
  const out = [];
  const err = [];
  const calls = [];
  const code = verifyDist(app, env, { iconReference: referenceIcon(app), run: (cmd, args, opts) => { calls.push({ cmd, args }); return run(cmd, args, opts); }, out: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out, err, calls };
}
/** Exactly `name` (one check, or an array when one tool failure breaks several) fails: exit code 1, `[name] exit 1` printed, a violation on stderr, every other check `exit 0`. */
function assertOnlyFails(r, name) {
  const failing = [name].flat();
  assert.equal(r.code, 1, `exit code (stderr: ${r.err.join(' | ')})`);
  for (const f of failing) {
    assert.ok(r.out.includes(`[${f}] exit 1`), `missing [${f}] exit 1 in ${r.out.join(' | ')}`);
    assert.ok(r.err.some((l) => l.startsWith(`[${f}] `)), 'no violation on stderr');
  }
  for (const other of CHECKS.filter((c) => !failing.includes(c))) assert.ok(r.out.includes(`[${other}] exit 0`), `[${other}] should still pass: ${r.out.join(' | ')}`);
}

test('test_verifyDist_wiring_good_bundle_exits_0_with_every_check_passing', () => {
  const r = exec(bundle(), goodRun());
  assert.deepEqual(r.err, []);
  assert.equal(r.code, 0);
  for (const c of CHECKS) assert.ok(r.out.includes(`[${c}] exit 0`), c);
  assert.ok(r.out.includes('[codesign-leaf-pin] skip'));
});
test('test_verifyDist_wiring_system_tools_are_called_by_absolute_path', () => {
  const r = exec(bundle(), goodRun());
  const names = r.calls.filter((c) => c.cmd !== process.execPath).map((c) => c.cmd);
  assert.ok(names.length > 30);
  assert.deepEqual([...new Set(names)].sort(), ['/usr/bin/codesign', '/usr/bin/plutil', '/usr/bin/xattr']);
});
test('test_verifyDist_wiring_leaf_pin_failure_alone_exits_1', () => {
  const run = failWhen((_c, args) => args.some((a) => a.startsWith('-R=')), undefined, goodRun(true));
  const r = exec(bundle(), run, { BETO_SIGN_IDENTITY: HASH });
  assert.equal(r.code, 1);
  assert.ok(r.out.includes('[codesign-leaf-pin] exit 1'));
  assert.ok(r.out.includes('[codesign-identity] exit 0'));
  assert.equal(exec(bundle(), goodRun(true), { BETO_SIGN_IDENTITY: HASH }).code, 0);
});

const RUN_CASES = [
  ['codesign-verify', 'codesign_verify_exit_1', failWhen((c, a) => tool(c, 'codesign') && a.includes('--verbose=2'))],
  ['codesign-identity', 'codesign_dvv_exit_1', failWhen((c, a) => tool(c, 'codesign') && a.includes('-dvv') && a.length === 2)],
  ['codesign-identity', 'identifier_of_another_app', failWhen((c, a) => tool(c, 'codesign') && a.includes('-dvv') && a.length === 2, ok('', 'Identifier=com.other\nSignature=adhoc\n'))],
  ['nested-macho', 'nested_file_codesign_exit_1', failWhen((c, a) => tool(c, 'codesign') && a[0] === '--verify' && a[1] === '--strict')],
  ['entitlements', 'entitlements_read_exit_1', failWhen((c, a) => tool(c, 'codesign') && a[0] === '-d' && a.includes('--entitlements'))],
  [['info-plist', 'app-icon'], 'plutil_exit_1', failWhen((c) => tool(c, 'plutil'))],
  [['info-plist', 'app-icon'], 'plutil_output_not_json', failWhen((c) => tool(c, 'plutil'), ok('not json {'))],
  ['app-icon', 'plutil_without_CFBundleIconFile', failWhen((c) => tool(c, 'plutil'), ok(PLIST.replace('"CFBundleIconFile":"icon.icns",', '')))],
  ['info-plist', 'plutil_wrong_bundle_id', failWhen((c) => tool(c, 'plutil'), ok(PLIST.replace('vn.beto.editor', 'x.y')))],
  ['quarantine', 'xattr_lists_quarantine', failWhen((c) => tool(c, 'xattr'), ok('com.apple.quarantine: 0081;5f;Safari;'))],
  ['quarantine', 'xattr_cannot_start', failWhen((c) => tool(c, 'xattr'), { status: 127, stdout: '', stderr: 'spawn ENOENT' })],
  ['check-ffmpeg-buildconf', 'buildconf_checker_exit_1', failWhen((c, a) => c === process.execPath && a[0].endsWith('check-ffmpeg-buildconf.mjs'))],
  ['check-macho-bundle', 'macho_checker_exit_1', failWhen((c, a) => c === process.execPath && a[0].endsWith('check-macho-bundle.mjs'))],
];
for (const [check, name, run] of RUN_CASES) {
  test(`test_verifyDist_wiring_${name}_makes_only_${[check].flat().join('_and_')}_fail_and_exit_1`, () => {
    assertOnlyFails(exec(bundle(), run), check);
  });
}

const FS_CASES = [
  ['app-icon', 'icon_file_missing', { skip: ['Contents/Resources/icon.icns'] }],
  ['asar-layout', 'app_asar_missing', { skip: ['Contents/Resources/app.asar'] }],
  ['asar-layout', 'default_app_asar_present', { extra: ['default_app.asar'] }],
  ['licence-files', 'licence_file_missing', { skip: ['Contents/Resources/licenses/ffmpeg/SOURCE.md'] }],
  ['no-update-feed', 'app_update_yml_present', { extra: ['app-update.yml'] }],
  ['nested-macho', 'only_6_real_dylibs', { skip: ['Contents/Resources/lib/lib6.dylib'] }],
  ['fuses', 'runAsNode_fuse_on', { fuses: '110011001' }],
];
for (const [check, name, opts] of FS_CASES) {
  test(`test_verifyDist_wiring_${name}_makes_only_${check}_fail_and_exit_1`, () => {
    assertOnlyFails(exec(bundle(opts), goodRun()), check);
  });
}
test('test_verifyDist_wiring_real_run_of_a_tool_that_cannot_start_reports_status_127_and_a_reason', () => {
  const r = realRun('/nonexistent/beto-no-such-tool', []);
  assert.equal(r.status, 127);
  assert.notEqual(r.stderr, '');
  assert.equal(realRun(process.execPath, ['-e', 'process.exit(3)']).status, 3);
});
