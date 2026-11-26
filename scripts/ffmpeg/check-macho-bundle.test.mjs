// check-macho-bundle.mjs: deployment target 13.0 + dependencies only in /usr/lib, /System, @rpath (review M5).
// Pure parsing is tested on canned `otool` text; the CLI is tested with a stub `otool` (works on any OS, no binary needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMinos, parseDeps, parseRpaths, evaluateMacho } from './check-macho-bundle.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-macho-bundle.mjs');
const BUILD_VERSION = (minos) => `Load command 9\n      cmd LC_BUILD_VERSION\n  cmdsize 32\n platform 1\n    minos ${minos}\n      sdk 15.5\n   ntools 1\n`;
const RPATH = 'Load command 20\n          cmd LC_RPATH\n      cmdsize 40\n         path @executable_path/../lib (offset 12)\n';
const DEPS_OK = 'bin/ffmpeg:\n\t@rpath/libavcodec.63.dylib (compatibility version 63.0.0, current version 63.1.102)\n\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0)\n\t/System/Library/Frameworks/VideoToolbox.framework/Versions/A/VideoToolbox (compatibility version 1.0.0)\n';

test('test_machoBundle_parse_minos_reads_build_version', () => {
  assert.equal(parseMinos(BUILD_VERSION('13.0')), '13.0');
  assert.equal(parseMinos('no build version here'), null);
});
test('test_machoBundle_parse_deps_skips_header_line_and_strips_versions', () => {
  assert.deepEqual(parseDeps(DEPS_OK), ['@rpath/libavcodec.63.dylib', '/usr/lib/libSystem.B.dylib', '/System/Library/Frameworks/VideoToolbox.framework/Versions/A/VideoToolbox']);
});
test('test_machoBundle_parse_rpaths_reads_lc_rpath_paths', () => {
  assert.deepEqual(parseRpaths(RPATH), ['@executable_path/../lib']);
});

test('test_machoBundle_clean_exe_and_dylib_have_no_violations', () => {
  // Arrange + Act
  const exe = evaluateMacho({ file: 'bin/ffmpeg', kind: 'exe', minos: '13.0', deps: parseDeps(DEPS_OK), rpaths: ['@executable_path/../lib'] });
  const lib = evaluateMacho({ file: 'lib/libavutil.61.dylib', kind: 'dylib', minos: '13.0', deps: ['@rpath/libavutil.61.dylib', '/usr/lib/libz.1.dylib'], rpaths: [] });
  // Assert
  assert.deepEqual([...exe, ...lib], []);
});
test('test_machoBundle_minos_15_or_missing_is_a_violation', () => {
  assert.match(evaluateMacho({ file: 'a', kind: 'dylib', minos: '15.0', deps: [], rpaths: [] })[0], /minos 15\.0/);
  assert.match(evaluateMacho({ file: 'a', kind: 'dylib', minos: null, deps: [], rpaths: [] })[0], /minos/);
});
test('test_machoBundle_homebrew_or_absolute_dependency_is_a_violation', () => {
  const v = evaluateMacho({ file: 'a', kind: 'dylib', minos: '13.0', deps: ['/opt/homebrew/lib/libx264.dylib', '/usr/local/lib/libz.dylib', '@loader_path/x.dylib'], rpaths: [] });
  assert.equal(v.length, 3);
});
test('test_machoBundle_executable_without_rpath_is_a_violation', () => {
  assert.match(evaluateMacho({ file: 'bin/ffmpeg', kind: 'exe', minos: '13.0', deps: [], rpaths: [] })[0], /LC_RPATH/);
});

/** Stub `otool`: answers -l / -L for the file named on the command line from `<file>.l` / `<file>.L` next to it. */
function makeBundle({ minos = '13.0', deps = DEPS_OK, rpath = RPATH } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'beto-macho-'));
  mkdirSync(path.join(dir, 'bin'));
  mkdirSync(path.join(dir, 'lib'));
  writeFileSync(path.join(dir, 'bin', 'ffmpeg'), 'x');
  writeFileSync(path.join(dir, 'lib', 'libavutil.61.dylib'), 'x');
  symlinkSync('libavutil.61.dylib', path.join(dir, 'lib', 'libavutil.dylib')); // symlinks must be skipped
  writeFileSync(path.join(dir, 'stub-l-exe'), BUILD_VERSION(minos) + rpath);
  writeFileSync(path.join(dir, 'stub-l-lib'), BUILD_VERSION(minos));
  writeFileSync(path.join(dir, 'stub-L'), deps);
  const stub = `#!/bin/sh\ncase "$1:$2" in\n  -l:*/bin/*) cat "${dir}/stub-l-exe" ;;\n  -l:*) cat "${dir}/stub-l-lib" ;;\n  -L:*) cat "${dir}/stub-L" ;;\nesac\n`;
  writeFileSync(path.join(dir, 'otool'), stub);
  chmodSync(path.join(dir, 'otool'), 0o755);
  return dir;
}
function runCli(dir) {
  const res = spawnSync(process.execPath, [CLI, dir], { encoding: 'utf8', env: { ...process.env, OTOOL: path.join(dir, 'otool') } });
  return { status: res.status, report: res.stdout ? JSON.parse(res.stdout) : null, stderr: res.stderr };
}

test('test_machoBundleCli_clean_stub_bundle_exits_0_and_counts_files_without_symlinks', () => {
  const dir = makeBundle();
  try {
    const { status, report } = runCli(dir);
    assert.equal(status, 0, JSON.stringify(report));
    assert.deepEqual(report, { checked: 2, violations: [] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('test_machoBundleCli_minos_15_exits_1', () => {
  const dir = makeBundle({ minos: '15.0' });
  try {
    const { status, report } = runCli(dir);
    assert.equal(status, 1);
    assert.ok(report.violations.some((v) => v.includes('minos 15.0')), JSON.stringify(report));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('test_machoBundleCli_homebrew_dependency_exits_1', () => {
  const dir = makeBundle({ deps: `${DEPS_OK}\t/opt/homebrew/opt/x264/lib/libx264.165.dylib (compatibility version 1.0.0)\n` });
  try {
    const { status, report } = runCli(dir);
    assert.equal(status, 1);
    assert.ok(report.violations.some((v) => v.includes('/opt/homebrew')), JSON.stringify(report));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('test_machoBundleCli_default_dir_missing_or_explicit_missing_dir_exits_2', () => {
  // No argument means ./vendor/ffmpeg relative to the cwd: run it from an empty temp dir.
  assert.equal(spawnSync(process.execPath, [CLI], { encoding: 'utf8', cwd: tmpdir() }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, '/nonexistent/ffmpeg-bundle'], { encoding: 'utf8' }).status, 2);
});
