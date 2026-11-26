// Rules of scripts/ffmpeg/check-ffmpeg-buildconf.mjs (NFR-009, AC-034, S-05), fed through `--from-stdin` (JSON).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  CHECKER, EXPECTED_FLAGS, REQUIRED_ENCODERS, CLEAN_FILTERS, ALLOWED_DEMUXERS, ALLOWED_PROTOCOLS,
  buildconfText, cleanInput, encoderList, filterList, demuxerList, protocolList, runChecker, violates,
} from './buildconf-test-fixtures.mjs';

const withFlags = (...extra) => cleanInput({ buildconf: buildconfText([...EXPECTED_FLAGS, ...extra]) });

test('test_buildconfCheck_enable_gpl_line_exits_1', () => violates(withFlags('--enable-gpl'), '--enable-gpl'));
test('test_buildconfCheck_libx264_line_exits_1', () => violates(withFlags('--enable-libx264'), 'libx264'));
test('test_buildconfCheck_nonfree_libx265_libfdk_each_reported_exits_1', () => {
  const input = withFlags('--enable-nonfree', '--enable-libx265', '--enable-libfdk-aac');
  for (const flag of ['nonfree', 'libx265', 'libfdk']) violates(input, flag);
});
test('test_buildconfCheck_version_not_9_0_2_exits_1', () => violates(cleanInput({ version: 'ffmpeg version 8.1 Copyright' }), 'version'));

test('test_buildconfCheck_clean_lgpl_buildconf_exits_0', () => {
  // Arrange + Act
  const { status, report } = runChecker(cleanInput());
  // Assert
  assert.equal(status, 0, JSON.stringify(report));
  assert.deepEqual(report, { violations: [], missing: [] });
});

test('test_buildconfCheck_different_prefix_path_still_exits_0', () => {
  // Arrange: --prefix is the one flag the build script adds, so its value differs per machine.
  const input = cleanInput({ buildconf: buildconfText(EXPECTED_FLAGS, '/Users/other/project/vendor/ffmpeg') });
  // Act + Assert
  assert.equal(runChecker(input).status, 0);
});

test('test_buildconfCheck_empty_buildconf_exits_1_not_open', () => violates(cleanInput({ buildconf: '' }), 'buildconf'));
test('test_buildconfCheck_buildconf_without_prefix_exits_1', () => {
  violates(cleanInput({ buildconf: buildconfText(EXPECTED_FLAGS).replace(/--prefix=\S+/, '') }), '--prefix');
});

test('test_buildconfCheck_enable_version3_exits_1_owner_decision_lgpl_2_1_only', () => {
  violates(withFlags('--enable-version3'), '--enable-version3');
});
test('test_buildconfCheck_static_build_exits_1', () => {
  const flags = EXPECTED_FLAGS.map((f) => (f === '--enable-shared' ? '--disable-shared' : f === '--disable-static' ? '--enable-static' : f));
  violates(cleanInput({ buildconf: buildconfText(flags) }), '--enable-static');
});
test('test_buildconfCheck_missing_enable_shared_exits_1', () => {
  violates(cleanInput({ buildconf: buildconfText(EXPECTED_FLAGS.filter((f) => f !== '--enable-shared')) }), '--enable-shared');
});
test('test_buildconfCheck_unexpected_enable_flag_exits_1_allow_list', () => {
  violates(withFlags('--enable-libxvid'), 'unexpected buildconf flag --enable-libxvid');
});
test('test_buildconfCheck_missing_expected_flag_exits_1', () => {
  violates(cleanInput({ buildconf: buildconfText(EXPECTED_FLAGS.filter((f) => f !== '--disable-protocols')) }), '--disable-protocols');
});

test('test_buildconfCheck_license_text_not_lgpl_2_1_exits_1', () => {
  violates(cleanInput({ license: 'This program is free software; GNU General Public License version 2' }), 'license');
  violates(cleanInput({ license: LGPL_V3 }), 'license');
  violates(cleanInput({ license: '' }), 'license');
});
const LGPL_V3 = 'modify it under the terms of the GNU Lesser General Public\nLicense as published by the Free Software Foundation; either\nversion 3 of the License, or (at your option) any later version.';

test('test_buildconfCheck_missing_h264_videotoolbox_reports_missing', () => {
  // Arrange + Act
  const { status, report } = runChecker(cleanInput({ encoders: encoderList(['hevc_videotoolbox', 'aac', 'png']) }));
  // Assert
  assert.equal(status, 1);
  assert.deepEqual(report, { violations: [], missing: ['encoder:h264_videotoolbox'] });
});
test('test_buildconfCheck_missing_lutyuv_reports_missing_and_eq_is_not_required', () => {
  // Arrange: eq is GPL-only (OQ-016), so a clean build has lutyuv + hue and no eq.
  const { status, report } = runChecker(cleanInput({ filters: filterList(CLEAN_FILTERS.filter((f) => f !== 'lutyuv')) }));
  // Assert
  assert.equal(status, 1);
  assert.deepEqual(report.missing, ['filter:lutyuv']);
});
test('test_buildconfCheck_gpl_only_encoder_listed_exits_1', () => violates(cleanInput({ encoders: encoderList([...REQUIRED_ENCODERS, 'libx264']) }), 'libx264'));

test('test_buildconfCheck_s05_hls_dash_rtsp_demuxers_listed_exit_1', () => {
  for (const name of ['hls', 'dash', 'rtsp', 'matroska,webm']) violates(cleanInput({ demuxers: demuxerList([...ALLOWED_DEMUXERS, name]) }), name.split(',')[0]);
});
test('test_buildconfCheck_s05_network_protocols_listed_exit_1', () => {
  for (const name of ['http', 'https', 'tcp', 'rtmp']) violates(cleanInput({ protocols: protocolList([...ALLOWED_PROTOCOLS, name]) }), name);
});
test('test_buildconfCheck_s05_movie_and_amovie_filters_listed_exit_1', () => {
  for (const name of ['movie', 'amovie']) violates(cleanInput({ filters: filterList([...CLEAN_FILTERS, name]) }), name);
});
test('test_buildconfCheck_s05_file_reading_filters_listed_exit_1', () => {
  for (const name of ['lut3d', 'haldclut', 'sendcmd', 'asendcmd', 'sofalizer']) violates(cleanInput({ filters: filterList([...CLEAN_FILTERS, name]) }), name);
});
test('test_buildconfCheck_s05_required_demuxer_mov_missing_reports_missing', () => {
  const { status, report } = runChecker(cleanInput({ demuxers: demuxerList(ALLOWED_DEMUXERS.filter((d) => d !== 'mov')) }));
  assert.equal(status, 1);
  assert.deepEqual(report.missing, ['demuxer:mov']);
});
test('test_buildconfCheck_s05_empty_demuxer_and_protocol_lists_fail_closed', () => {
  assert.equal(runChecker(cleanInput({ demuxers: '' })).status, 1);
  assert.equal(runChecker(cleanInput({ protocols: '' })).status, 1);
});

test('test_buildconfCheck_stdin_field_missing_or_not_a_string_exits_2', () => {
  // Arrange
  const noLicense = cleanInput();
  delete noLicense.license;
  // Act + Assert
  assert.equal(runChecker(noLicense).status, 2);
  assert.equal(runChecker(cleanInput({ buildconf: 42 })).status, 2);
  const res = spawnSync(process.execPath, [CHECKER, '--from-stdin'], { input: 'null', encoding: 'utf8' });
  assert.equal(res.status, 2);
  assert.doesNotMatch(res.stderr, /at .*\.mjs:\d+/, 'no stack trace');
});

test('test_buildconfCheck_no_arguments_exits_2_with_usage', () => {
  const res = spawnSync(process.execPath, [CHECKER], { encoding: 'utf8' });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /usage/i);
});
test('test_buildconfCheck_nonexistent_binary_exits_2_not_crash', () => {
  const res = spawnSync(process.execPath, [CHECKER, '/nonexistent/ffmpeg'], { encoding: 'utf8' });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /cannot run/i);
});
