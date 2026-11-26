// Filter allow-list of scripts/ffmpeg/check-ffmpeg-buildconf.mjs (security finding N1, S-05): `ffmpeg -filters` must equal
// the `--enable-filter=` list of configure-flags.txt (+ the four buffer filters libavfilter always builds).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parsePolicy } from './buildconf-rules.mjs';
import {
  ALLOWED_FILTERS, ALWAYS_ON_FILTERS, CLEAN_FILTERS, EXPECTED_FLAGS, HERE, cleanInput, filterList, runChecker, violates,
} from './buildconf-test-fixtures.mjs';

// Filters that read or write a file named in an option (security audit S-05 + code review N1). Spec, not imported from the rules.
const FILE_IO_FILTERS = [
  'movie', 'amovie', 'lut3d', 'haldclut', 'sendcmd', 'asendcmd', 'sofalizer',
  'curves', 'arnndn', 'fieldhint', 'psnr', 'vmafmotion', 'metadata', 'ametadata',
];
const withFilters = (names) => cleanInput({ filters: filterList(names) });

test('test_filterGate_clean_allow_list_listing_exits_0', () => {
  // Arrange + Act
  const { status, report } = runChecker(cleanInput());
  // Assert
  assert.equal(status, 0, JSON.stringify(report));
  assert.deepEqual(report, { violations: [], missing: [] });
});

test('test_filterGate_extra_filter_listed_exits_1_not_in_allow_list', () => {
  // Arrange: filters that exist in a default build but that BETO never uses.
  for (const name of ['drawtext', 'geq', 'showwavespic', 'subtitles']) {
    // Act + Assert
    violates(withFilters([...CLEAN_FILTERS, name]), `filter ${name} is not in the allow-list`);
  }
});

test('test_filterGate_allowed_filter_missing_reports_missing_and_exits_1', () => {
  for (const name of ['xfade', 'lutyuv', 'hue', 'ssim', 'null', 'anull', 'transpose']) {
    // Arrange
    const input = withFilters(CLEAN_FILTERS.filter((f) => f !== name));
    // Act
    const { status, report } = runChecker(input);
    // Assert
    assert.equal(status, 1, name);
    assert.deepEqual(report, { violations: [], missing: [`filter:${name}`] });
  }
});

test('test_filterGate_empty_filter_output_fails_closed', () => {
  // Arrange + Act
  const { status, report } = runChecker(withFilters([]));
  // Assert: nothing listed proves nothing, so it is a violation (not a silent pass).
  assert.equal(status, 1);
  assert.ok(report.violations.some((v) => v.includes('no filters listed')), JSON.stringify(report));
});

test('test_filterGate_garbage_filter_output_fails_closed', () => {
  violates(cleanInput({ filters: 'Segmentation fault\n' }), 'no filters listed');
});

test('test_filterGate_file_reading_or_writing_filters_each_exit_1_with_explicit_message', () => {
  for (const name of FILE_IO_FILTERS) {
    violates(withFilters([...CLEAN_FILTERS, name]), `filter ${name} is present (reads or writes files named in an option)`);
  }
});

test('test_filterGate_buffer_filters_missing_reports_missing', () => {
  for (const name of ALWAYS_ON_FILTERS) {
    const { status, report } = runChecker(withFilters(CLEAN_FILTERS.filter((f) => f !== name)));
    assert.equal(status, 1, name);
    assert.deepEqual(report.missing, [`filter:${name}`]);
  }
});

test('test_filterPolicy_flags_disable_all_filters_before_enabling_the_allow_list', () => {
  // Arrange
  const disableAt = EXPECTED_FLAGS.indexOf('--disable-filters');
  const firstEnable = EXPECTED_FLAGS.findIndex((f) => f.startsWith('--enable-filter='));
  // Assert
  assert.ok(disableAt >= 0, '--disable-filters missing');
  assert.ok(firstEnable > disableAt, '--enable-filter must come after --disable-filters');
});

test('test_filterPolicy_allow_list_has_no_duplicates_no_file_io_filter_and_no_gpl_eq', () => {
  // Arrange + Assert
  assert.equal(new Set(ALLOWED_FILTERS).size, ALLOWED_FILTERS.length, 'duplicate --enable-filter name');
  for (const name of FILE_IO_FILTERS) assert.ok(!ALLOWED_FILTERS.includes(name), `${name} must not be allowed`);
  assert.ok(!ALLOWED_FILTERS.includes('eq'), 'eq is GPL-only (OQ-016)');
});

test('test_filterPolicy_allow_list_contains_every_filter_the_app_graphs_use', () => {
  // Arrange: P04 proxy/thumbnails, P08 export chain, P10 overlay, P11 audio, P12 colour + transitions, ffmpeg auto-inserted ones.
  const needed = [
    'setpts', 'fps', 'scale', 'pad', 'format', 'setsar', 'concat', 'color', 'overlay', 'trim', 'tile', 'null', 'anull',
    'xfade', 'fade', 'lutyuv', 'hue', 'transpose', 'hflip', 'vflip',
    'asetpts', 'aresample', 'aformat', 'atrim', 'apad', 'adelay', 'amix', 'volume', 'afade', 'volumedetect', 'silencedetect',
    'ssim',
  ];
  // Assert
  assert.deepEqual(needed.filter((n) => !ALLOWED_FILTERS.includes(n)), []);
});

test('test_filterPolicy_flags_keep_disable_filter_guard_for_every_file_io_filter', () => {
  // Arrange
  const guard = EXPECTED_FLAGS.find((f) => f.startsWith('--disable-filter='));
  // Assert
  assert.ok(guard, '--disable-filter= extra guard missing');
  assert.deepEqual(FILE_IO_FILTERS.filter((n) => !guard.slice('--disable-filter='.length).split(',').includes(n)), []);
});

test('test_filterPolicy_allow_list_contains_every_filter_configure_forces_for_the_ffmpeg_program', () => {
  // Arrange: `ffmpeg_select` in FFmpeg 9.0.2 ./configure. Building the CLI turns these on whatever --disable-filter says,
  // so a missing name here means the gate fails on a build that is correct.
  const forcedByConfigure = ['aformat', 'anull', 'atrim', 'crop', 'format', 'hflip', 'null', 'rotate', 'transpose', 'trim', 'vflip'];
  // Assert
  assert.deepEqual(forcedByConfigure.filter((n) => !ALLOWED_FILTERS.includes(n)), []);
});

test('test_filterPolicy_exact_43_filter_names_pinned_adding_one_needs_a_reviewed_test_edit', () => {
  // Arrange: the approved set (T-014 / N1, review L2). configure-flags.txt is both policy and build input, so a new
  // `--enable-filter=` there passes the gate by itself; this literal list is what forces a visible edit and a review.
  const approved = [
    'abuffer', 'abuffersink', 'adelay', 'aevalsrc', 'afade', 'aformat', 'amix', 'anull', 'apad', 'aresample', 'asetpts', 'atrim',
    'buffer', 'buffersink', 'color', 'concat', 'crop', 'fade', 'format', 'fps', 'hflip', 'hue', 'lutyuv', 'null', 'overlay', 'pad',
    'pan', 'rotate', 'scale', 'setpts', 'setsar', 'settb', 'silencedetect', 'sine', 'ssim', 'testsrc2', 'tile', 'transpose', 'trim',
    'vflip', 'volume', 'volumedetect', 'xfade',
  ];
  // Act
  const actual = [...parsePolicy(readFileSync(path.join(HERE, 'configure-flags.txt'), 'utf8')).filters].sort();
  // Assert
  assert.equal(approved.length, 43);
  assert.deepEqual(actual, [...approved].sort());
});
