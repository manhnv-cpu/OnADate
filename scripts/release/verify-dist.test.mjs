// verify-dist orchestration: argument validation, argv handed to codesign / checkers, entitlements walk.
// `run` is a recording fake, so these tests need neither macOS nor a real bundle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkEntitlements, verifyDist } from './verify-dist.mjs';

const HASH = 'A1B2C3D4E5F60718293A4B5C6D7E8F9012345678';
const MACHO = Buffer.from('cffaedfe00000000', 'hex');
const dirs = [];
function makeApp() {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-dist-test-'));
  dirs.push(root);
  const app = path.join(root, 'BETO.app');
  mkdirSync(path.join(app, 'Contents', 'Resources'), { recursive: true });
  return app;
}
function fakeIo(over = {}) {
  const calls = [];
  const out = [];
  const err = [];
  const run = (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { status: 0, stdout: '', stderr: '' }; };
  return { calls, out, err, io: { run: over.run ?? run, out: (s) => out.push(s), err: (s) => err.push(s) } };
}
test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('test_verifyDist_identity_env_not_40_hex_exits_2', () => {
  const { io, calls } = fakeIo();
  assert.equal(verifyDist(makeApp(), { BETO_SIGN_IDENTITY: 'BETO Local Signing' }, io), 2);
  assert.equal(calls.length, 0);
});
test('test_verifyDist_missing_app_directory_exits_2', () => {
  const { io, calls } = fakeIo();
  assert.equal(verifyDist(path.join(tmpdir(), 'verify-dist-no-such', 'BETO.app'), {}, io), 2);
  assert.equal(calls.length, 0);
});
test('test_verifyDist_leaf_pin_requirement_uses_identity_hash', () => {
  // Arrange
  const app = makeApp();
  const { io, calls, out } = fakeIo();
  // Act
  verifyDist(app, { BETO_SIGN_IDENTITY: HASH }, io);
  // Assert: one codesign call carries the pin, and the skip line is absent
  const pin = calls.find((c) => c.cmd === '/usr/bin/codesign' && c.args.includes(`-R=certificate leaf = H"${HASH}"`));
  assert.ok(pin, 'leaf pin argv missing');
  assert.deepEqual(pin.args.slice(0, 3), ['--verify', '--deep', '--strict']);
  assert.equal(pin.args.at(-1), app);
  assert.ok(!out.some((l) => l.includes('[codesign-leaf-pin] skip')));
});
test('test_verifyDist_without_identity_env_prints_leaf_pin_skip_and_never_pins', () => {
  const { io, calls, out } = fakeIo();
  verifyDist(makeApp(), {}, io);
  assert.ok(out.includes('[codesign-leaf-pin] skip'));
  assert.ok(!calls.some((c) => c.args.some((a) => a.startsWith('-R='))));
});
test('test_verifyDist_bundle_checks_point_inside_app_not_vendor', () => {
  // Arrange: env carries DYLD_* that must not reach the checkers
  const app = makeApp();
  const { io, calls } = fakeIo();
  const prev = process.env.DYLD_LIBRARY_PATH;
  process.env.DYLD_LIBRARY_PATH = '/tmp/evil';
  try {
    // Act
    verifyDist(app, {}, io);
  } finally {
    if (prev === undefined) delete process.env.DYLD_LIBRARY_PATH; else process.env.DYLD_LIBRARY_PATH = prev;
  }
  // Assert
  const macho = calls.find((c) => c.args[0]?.endsWith('check-macho-bundle.mjs'));
  const buildconf = calls.find((c) => c.args[0]?.endsWith('check-ffmpeg-buildconf.mjs'));
  assert.deepEqual(macho.args.slice(1), [path.join(app, 'Contents', 'Resources')]);
  assert.deepEqual(buildconf.args.slice(1), [path.join(app, 'Contents', 'Resources', 'bin', 'ffmpeg')]);
  for (const c of [macho, buildconf]) {
    assert.ok(!c.args.join(' ').includes('vendor/'));
    assert.equal(Object.keys(c.opts.env).some((k) => k.startsWith('DYLD_')), false);
  }
});

function treeWithMachos() {
  const app = makeApp();
  const a = path.join(app, 'Contents', 'Frameworks', 'X.framework', 'Versions', 'A');
  mkdirSync(a, { recursive: true });
  writeFileSync(path.join(a, 'X'), MACHO);
  writeFileSync(path.join(a, 'notes.txt'), 'plain text');
  symlinkSync('A', path.join(app, 'Contents', 'Frameworks', 'X.framework', 'Versions', 'Current'));
  symlinkSync(path.join('Versions', 'Current', 'X'), path.join(app, 'Contents', 'Frameworks', 'X.framework', 'X'));
  writeFileSync(path.join(app, 'Contents', 'Resources', 'fat.dylib'), Buffer.from('cafebabf00000000', 'hex'));
  return app;
}
test('test_verifyDist_entitlements_walk_does_not_follow_symlinks_and_counts_machos', () => {
  const { io } = fakeIo();
  const result = checkEntitlements(treeWithMachos(), io.run, { minChecked: 2 });
  assert.equal(result.checked, 2); // X + fat.dylib; the Versions/Current and top-level symlinks are skipped
  assert.deepEqual(result.violations, []);
});
test('test_verifyDist_entitlements_checked_below_minimum_is_a_violation', () => {
  const { io } = fakeIo();
  const result = checkEntitlements(treeWithMachos(), io.run, { minChecked: 23 });
  assert.match(result.violations.join('\n'), /checked 2 < 23/);
});
test('test_verifyDist_entitlements_codesign_exit_nonzero_fails_the_check', () => {
  const run = () => ({ status: 1, stdout: '', stderr: 'code object is not signed at all' });
  const result = checkEntitlements(treeWithMachos(), run, { minChecked: 1 });
  assert.equal(result.violations.length, 2);
  assert.match(result.violations[0], /codesign exit 1/);
});
test('test_verifyDist_entitlements_key_without_runtime_flag_fails_the_check', () => {
  const key = '<plist><dict><key>com.apple.security.cs.disable-library-validation</key><true/></dict></plist>';
  const run = (_cmd, args) => (args[0] === '-d' && args.includes('--entitlements') ? { status: 0, stdout: key, stderr: '' } : { status: 0, stdout: '', stderr: 'flags=0x2(adhoc)' });
  const result = checkEntitlements(treeWithMachos(), run, { minChecked: 1 });
  assert.match(result.violations.join('\n'), /disable-library-validation/);
});
