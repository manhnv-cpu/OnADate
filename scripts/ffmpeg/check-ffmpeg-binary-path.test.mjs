// The BINARY path of the gate (what CI and P13 run): a stub executable prints canned ffmpeg text per sub-command.
// Regression for review H1: mutating collectFromBinary (empty or wrong -buildconf) used to leave every test green.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CHECKER, EXPECTED_FLAGS, buildconfText, cleanInput } from './buildconf-test-fixtures.mjs';

const SUBCOMMANDS = { version: '-version', buildconf: '-buildconf', license: '-L', encoders: '-encoders', filters: '-filters', demuxers: '-demuxers', protocols: '-protocols' };

/** Writes a stub `ffmpeg` that answers `ffmpeg -hide_banner <sub>` from files in the same temp dir. */
function makeStub(input, { exitCode = 0 } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'beto-stub-ffmpeg-'));
  for (const [field, sub] of Object.entries(SUBCOMMANDS)) writeFileSync(path.join(dir, `out${sub}`), input[field]);
  const script = `#!/bin/sh\nif [ "${exitCode}" != 0 ]; then echo "stub failure" >&2; exit ${exitCode}; fi\ncat "$(dirname "$0")/out$2"\n`;
  writeFileSync(path.join(dir, 'ffmpeg'), script);
  chmodSync(path.join(dir, 'ffmpeg'), 0o755);
  return { dir, bin: path.join(dir, 'ffmpeg') };
}

function check(input, opts) {
  const stub = makeStub(input, opts);
  try {
    const res = spawnSync(process.execPath, [CHECKER, stub.bin], { encoding: 'utf8' });
    let report = null;
    try { report = JSON.parse(res.stdout); } catch { /* stays null */ }
    return { status: res.status, report, stderr: res.stderr };
  } finally {
    rmSync(stub.dir, { recursive: true, force: true });
  }
}

test('test_buildconfCheckBinary_clean_stub_exits_0', () => {
  const { status, report } = check(cleanInput());
  assert.equal(status, 0, JSON.stringify(report));
  assert.deepEqual(report, { violations: [], missing: [] });
});

test('test_buildconfCheckBinary_stub_buildconf_with_enable_gpl_exits_1', () => {
  // Arrange
  const input = cleanInput({ buildconf: buildconfText([...EXPECTED_FLAGS, '--enable-gpl']) });
  // Act
  const { status, report } = check(input);
  // Assert
  assert.equal(status, 1);
  assert.ok(report.violations.some((v) => v.includes('--enable-gpl')), JSON.stringify(report));
});

test('test_buildconfCheckBinary_stub_exits_nonzero_gives_exit_2', () => {
  // Arrange + Act
  const { status, stderr } = check(cleanInput(), { exitCode: 3 });
  // Assert
  assert.equal(status, 2);
  assert.match(stderr, /cannot run/i);
});

test('test_buildconfCheckBinary_stub_prints_empty_buildconf_exits_1', () => {
  // Arrange + Act
  const { status, report } = check(cleanInput({ buildconf: '' }));
  // Assert
  assert.equal(status, 1);
  assert.ok(report.violations.some((v) => v.includes('buildconf')), JSON.stringify(report));
});

test('test_buildconfCheckBinary_gpl_text_only_in_version_output_does_not_hide_clean_buildconf_mutation', () => {
  // Arrange: -buildconf is empty but -version carries the full clean line; a gate reading -version for -buildconf stays green.
  const input = cleanInput({ buildconf: '', version: `${cleanInput().version}\nconfiguration: ${EXPECTED_FLAGS.join(' ')}` });
  // Act
  const { status } = check(input);
  // Assert
  assert.equal(status, 1);
});

test('test_buildconfCheckBinary_stub_reports_gpl_license_text_exits_1', () => {
  const { status, report } = check(cleanInput({ license: 'GNU General Public License, version 2' }));
  assert.equal(status, 1);
  assert.ok(report.violations.some((v) => v.includes('license')), JSON.stringify(report));
});
