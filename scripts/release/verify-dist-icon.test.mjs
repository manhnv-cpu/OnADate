// verify-dist "app-icon" check (T-076): Info.plist CFBundleIconFile must name an .icns in Contents/Resources whose sha256 equals the
// reference build/icon.icns. Real fs fixtures in a temp dir (removed in the after-hook), scripted `run` for plutil.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkAppIcon } from './verify-dist-checks.mjs';

const REPO = path.join(import.meta.dirname, '..', '..');
const ICON = Buffer.from('icns-fixture-bytes-A');
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** `files` = Resources files (name -> bytes); returns the app dir and the reference icon path (holds ICON). */
function fixture(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-dist-icon-'));
  dirs.push(root);
  const app = path.join(root, 'BETO.app');
  mkdirSync(path.join(app, 'Contents', 'Resources'), { recursive: true });
  for (const [name, data] of Object.entries(files)) writeFileSync(path.join(app, 'Contents', 'Resources', name), data);
  const reference = path.join(root, 'icon.icns');
  writeFileSync(reference, ICON);
  return { app, reference };
}
const plist = (info) => () => ({ status: 0, stdout: JSON.stringify(info), stderr: '' });

test('test_checkAppIcon_icon_file_present_and_identical_to_reference_passes', () => {
  const { app, reference } = fixture({ 'icon.icns': ICON });
  const result = checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference);
  assert.deepEqual(result.violations, []);
});
test('test_checkAppIcon_icon_name_without_extension_resolves_to_icns', () => {
  const { app, reference } = fixture({ 'icon.icns': ICON });
  assert.deepEqual(checkAppIcon(app, plist({ CFBundleIconFile: 'icon' }), reference).violations, []);
});
test('test_checkAppIcon_plist_without_CFBundleIconFile_fails', () => {
  const { app, reference } = fixture({ 'icon.icns': ICON });
  const result = checkAppIcon(app, plist({ CFBundleIdentifier: 'vn.beto.editor' }), reference);
  assert.match(result.violations.join('\n'), /CFBundleIconFile/);
});
test('test_checkAppIcon_named_icon_file_missing_from_resources_fails', () => {
  const { app, reference } = fixture({});
  const result = checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference);
  assert.match(result.violations.join('\n'), /Resources\/icon\.icns.*missing/);
});
test('test_checkAppIcon_icon_bytes_differ_from_reference_fails_with_both_hashes', () => {
  const { app, reference } = fixture({ 'icon.icns': Buffer.from('some-other-icon') });
  const result = checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference);
  assert.match(result.violations.join('\n'), /sha256 [0-9a-f]{64} != build\/icon\.icns [0-9a-f]{64}/);
});
test('test_checkAppIcon_icon_name_escaping_resources_fails_without_reading_it', () => {
  const { app, reference } = fixture({});
  writeFileSync(path.join(app, 'Contents', 'evil.icns'), ICON);
  const result = checkAppIcon(app, plist({ CFBundleIconFile: '../evil.icns' }), reference);
  assert.match(result.violations.join('\n'), /plain file name/);
});
test('test_checkAppIcon_non_icns_extension_fails', () => {
  const { app, reference } = fixture({ 'icon.png': ICON });
  assert.match(checkAppIcon(app, plist({ CFBundleIconFile: 'icon.png' }), reference).violations.join('\n'), /\.icns/);
});
test('test_checkAppIcon_icon_with_same_length_and_one_flipped_byte_fails_on_sha256', () => {
  const flipped = Buffer.from(ICON);
  flipped[flipped.length - 1] ^= 0x01;
  const { app, reference } = fixture({ 'icon.icns': flipped });
  assert.equal(flipped.length, ICON.length);
  assert.match(checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference).violations.join('\n'), /sha256/);
});
test('test_checkAppIcon_icon_that_is_a_symlink_to_identical_bytes_fails_as_not_a_regular_file', () => {
  const { app, reference } = fixture({});
  symlinkSync(reference, path.join(app, 'Contents', 'Resources', 'icon.icns')); // target has the right bytes: only the lstat rule can reject it
  const result = checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference);
  assert.match(result.violations.join('\n'), /not a regular file/);
});
test('test_checkAppIcon_icon_that_is_a_directory_fails_as_not_a_regular_file', () => {
  const { app, reference } = fixture({});
  mkdirSync(path.join(app, 'Contents', 'Resources', 'icon.icns'));
  assert.match(checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), reference).violations.join('\n'), /not a regular file/);
});
for (const [name, value, expected] of [
  ['absolute_path', '/etc/icon.icns', /plain file name/],
  ['empty_string', '', /no CFBundleIconFile/],
  ['number', 42, /no CFBundleIconFile/],
  ['null', null, /no CFBundleIconFile/],
]) {
  test(`test_checkAppIcon_CFBundleIconFile_${name}_fails`, () => {
    const { app, reference } = fixture({ 'icon.icns': ICON });
    assert.match(checkAppIcon(app, plist({ CFBundleIconFile: value }), reference).violations.join('\n'), expected);
  });
}

test('test_checkAppIcon_plutil_failure_fails_closed_and_tool_is_called_by_absolute_path', () => {
  const { app, reference } = fixture({ 'icon.icns': ICON });
  const calls = [];
  const run = (cmd, args) => { calls.push({ cmd, args }); return { status: 1, stdout: '', stderr: 'boom' }; };
  const result = checkAppIcon(app, run, reference);
  assert.equal(result.violations.length, 1);
  assert.equal(calls[0].cmd, '/usr/bin/plutil');
  assert.equal(calls[0].args.at(-1), path.join(app, 'Contents', 'Info.plist'));
});
test('test_checkAppIcon_unreadable_reference_icon_fails_closed', () => {
  const { app } = fixture({ 'icon.icns': ICON });
  const result = checkAppIcon(app, plist({ CFBundleIconFile: 'icon.icns' }), path.join(app, 'no-such-reference.icns'));
  assert.match(result.violations.join('\n'), /reference build\/icon\.icns/);
});

test('test_buildIcon_repo_asset_is_an_icns_with_matching_header_length_and_wired_in_mac_config', () => {
  const icon = readFileSync(path.join(REPO, 'build', 'icon.icns'));
  assert.equal(icon.subarray(0, 4).toString('ascii'), 'icns');
  assert.equal(icon.readUInt32BE(4), icon.length, 'icns header length must equal file size');
  const macBlock = /^mac:\n((?: {2}.*\n|\n)*)/m.exec(readFileSync(path.join(REPO, 'electron-builder.yml'), 'utf8'))?.[1] ?? '';
  assert.match(macBlock, /^ {2}icon: build\/icon\.icns\s*$/m);
});
