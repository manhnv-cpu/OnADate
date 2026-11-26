// Tests for scripts/ffmpeg/build-ffmpeg-lgpl.sh guard rails that must hold before any compile starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'build-ffmpeg-lgpl.sh');

function runBuild(args, env = {}) {
  return spawnSync('bash', [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
}

test('test_buildScript_tarball_with_wrong_sha256_exits_1_before_configure', () => {
  // Arrange: a local "tarball" whose bytes do not match the pinned sha256.
  const dir = mkdtempSync(path.join(tmpdir(), 'beto-ffmpeg-build-'));
  const fake = path.join(dir, 'ffmpeg-9.0.2.tar.xz');
  writeFileSync(fake, 'not the real tarball');
  const out = path.join(dir, 'out');
  try {
    // Act
    const res = runBuild(['--out', out], { BETO_FFMPEG_TARBALL: fake });
    // Assert
    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stderr, /sha256 mismatch/i);
    assert.equal(existsSync(path.join(out, 'bin', 'ffmpeg')), false);
    assert.equal(readFileSync(fake, 'utf8'), 'not the real tarball', 'a user-supplied tarball is never deleted');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('test_buildScript_unknown_argument_exits_2_with_usage', () => {
  // Arrange + Act
  const res = runBuild(['--bogus']);
  // Assert
  assert.equal(res.status, 2);
  assert.match(res.stderr, /usage/i);
});

test('test_buildScript_configure_flags_keep_lgpl_and_rpath_contract', () => {
  // Arrange
  const flags = readFileSync(path.join(HERE, 'configure-flags.txt'), 'utf8')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  // Act + Assert
  for (const required of ['--enable-shared', '--disable-static', '--enable-videotoolbox', '--enable-audiotoolbox',
    '--install-name-dir=@rpath', '--extra-ldflags=-Wl,-rpath,@executable_path/../lib']) {
    assert.ok(flags.includes(required), `${required} missing`);
  }
  for (const required of ['--disable-autodetect', '--enable-zlib', '--disable-demuxers', '--disable-protocols',
    '--disable-filters', '--extra-cflags=-mmacosx-version-min=13.0', '--extra-ldflags=-mmacosx-version-min=13.0']) {
    assert.ok(flags.includes(required), `${required} missing (review M5 / S-05)`);
  }
  const guard = flags.find((f) => f.startsWith('--disable-filter='));
  for (const name of ['movie', 'amovie', 'lut3d', 'haldclut', 'sendcmd', 'asendcmd', 'sofalizer']) {
    assert.ok(guard?.includes(name), `--disable-filter guard lacks ${name} (S-05)`);
  }
  for (const f of flags) assert.doesNotMatch(f, /gpl|nonfree|libx26|libfdk/, `${f} would break the LGPL gate`);
  assert.ok(!flags.some((f) => f.startsWith('--prefix')), '--prefix is added by the script from --out');
});

const MARKER = '.beto-ffmpeg-out';

function withTempDir(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'beto-ffmpeg-build-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** A stub `curl` first on PATH: writes `bytes` to the -o target, then exits with `exitCode`. */
function stubCurl(dir, bytes, exitCode) {
  const bin = path.join(dir, 'stub-bin');
  mkdirSync(bin, { recursive: true });
  const script = `#!/bin/sh\nwhile [ $# -gt 0 ]; do if [ "$1" = -o ]; then out="$2"; fi; shift; done\nprintf '%s' '${bytes}' > "$out"\nexit ${exitCode}\n`;
  writeFileSync(path.join(bin, 'curl'), script);
  chmodSync(path.join(bin, 'curl'), 0o755);
  return { PATH: `${bin}:${process.env.PATH}` };
}

test('test_buildScript_non_empty_out_dir_without_marker_is_refused_and_left_untouched', () => withTempDir((dir) => {
  // Arrange: a directory the script did not create (think --out ~ or /usr/local).
  const out = path.join(dir, 'precious');
  mkdirSync(path.join(out, 'bin'), { recursive: true });
  writeFileSync(path.join(out, 'bin', 'mine'), 'keep me');
  // Act
  const res = runBuild(['--out', out]);
  // Assert
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /refus/i);
  assert.equal(readFileSync(path.join(out, 'bin', 'mine'), 'utf8'), 'keep me');
  assert.equal(existsSync(path.join(out, MARKER)), false);
}));

test('test_buildScript_failed_run_keeps_the_previous_good_build', () => withTempDir((dir) => {
  // Arrange: a marked out dir holding a previous build, and a tarball that fails the sha256 check.
  const out = path.join(dir, 'out');
  mkdirSync(path.join(out, 'bin'), { recursive: true });
  writeFileSync(path.join(out, MARKER), 'beto ffmpeg build output\n');
  writeFileSync(path.join(out, 'bin', 'ffmpeg'), 'GOOD BUILD');
  const fake = path.join(dir, 'ffmpeg-9.0.2.tar.xz');
  writeFileSync(fake, 'wrong bytes');
  // Act
  const res = runBuild(['--out', out], { BETO_FFMPEG_TARBALL: fake });
  // Assert
  assert.equal(res.status, 1, res.stderr);
  assert.equal(readFileSync(path.join(out, 'bin', 'ffmpeg'), 'utf8'), 'GOOD BUILD');
  assert.equal(existsSync(path.join(out, '.work')), false, 'staging dir is cleaned');
}));

test('test_buildScript_interrupted_download_leaves_no_tarball_and_bad_bytes_are_not_cached', () => withTempDir((dir) => {
  // Arrange
  const out = path.join(dir, 'out');
  const final = path.join(out, '.cache', 'ffmpeg-9.0.2.tar.xz');
  // Act 1: curl dies half way (exit 18 = partial transfer).
  const first = runBuild(['--out', out], stubCurl(dir, 'partial', 18));
  // Assert 1: nothing sits at the final path, so the next run downloads again instead of failing forever.
  assert.notEqual(first.status, 0);
  assert.equal(existsSync(final), false);
  // Act 2: curl "succeeds" with wrong bytes.
  const second = runBuild(['--out', out], stubCurl(dir, 'garbage', 0));
  // Assert 2: sha256 is checked on the .part file, which is then discarded.
  assert.equal(second.status, 1, second.stderr);
  assert.match(second.stderr, /sha256 mismatch/i);
  assert.equal(existsSync(final), false);
  assert.equal(existsSync(`${final}.part`), false);
}));

test('test_buildScript_targets_macos_13_and_cleans_up_on_exit', () => {
  // Arrange
  const text = readFileSync(SCRIPT, 'utf8');
  // Act + Assert: shape guards for what a unit test cannot compile (review M4/M5).
  assert.match(text, /^export MACOSX_DEPLOYMENT_TARGET=13\.0\b/m);
  assert.match(text, /^trap .* EXIT$/m);
  assert.match(text, /DESTDIR=/);
});
