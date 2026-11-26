// Fail-closed parsing of `-filters`, `-demuxers`, `-protocols` (review L1): after the header, EVERY non-empty line must parse.
// One line in another layout must not hide a component from the allow-list check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_DEMUXERS, ALLOWED_PROTOCOLS, CLEAN_FILTERS, cleanInput, demuxerList, filterList, protocolList, runChecker, violates,
} from './buildconf-test-fixtures.mjs';

const withLine = (listing, line) => `${listing}\n${line}`;
const FILTERS = filterList(CLEAN_FILTERS);
const DEMUXERS = demuxerList(ALLOWED_DEMUXERS);

test('test_filterListing_drifted_line_hiding_drawtext_exits_1_each_layout', () => {
  const drifted = [
    ' TSC drawtext        V->V       3-char flags',
    ' T drawtext          V->V       1-char flag',
    ' TSdrawtext          V->V       name glued to flags',
    ' .. drawtext         Draw text onto video frames.', // no I/O column
    'drawtext V->V x', // no flag column at all
    ' TS drawtext        ->V        empty input side of the I/O column',
    ' TS V->V             name column missing',
  ];
  for (const line of drifted) violates(cleanInput({ filters: withLine(FILTERS, line) }), 'unparsed filter line');
});

test('test_demuxerListing_drifted_line_exits_1_each_layout', () => {
  const drifted = [' DE  hls             muxer flag in a demuxer list', ' D hls              1 flag', ' Dhls glued', 'D   hls no leading space', '  D   hls extra indent'];
  for (const line of drifted) violates(cleanInput({ demuxers: withLine(DEMUXERS, line) }), 'unparsed demuxer line');
});

test('test_protocolListing_drifted_line_exits_1_each_layout', () => {
  const base = protocolList(ALLOWED_PROTOCOLS);
  const drifted = ['  http extra words', ' http', '   http', 'http', 'Input :'];
  for (const line of drifted) violates(cleanInput({ protocols: withLine(base, line) }), 'unparsed protocol line');
  // A well-formed extra row is a plain allow-list violation.
  violates(cleanInput({ protocols: withLine(base, '  http') }), 'protocol http is not in the allow-list');
});

test('test_listing_missing_separator_exits_1_for_filters_and_demuxers', () => {
  violates(cleanInput({ filters: FILTERS.replace(/^.*------.*$/m, '') }), 'no separator');
  violates(cleanInput({ demuxers: DEMUXERS.replace(/^ ---$/m, '') }), 'no separator');
});

test('test_listing_real_ffmpeg_9_0_2_layout_and_trailing_blank_lines_exit_0', () => {
  // Arrange: legend + rows copied from `vendor/ffmpeg/bin/ffmpeg -hide_banner -filters|-demuxers|-protocols`.
  const filters = [
    'Filters:', '  T.. = Timeline support', '  .S. = Slice threading', '  A = Audio input/output', '  V = Video input/output',
    '  N = Dynamic number and/or type of input/output', '  | = Source or sink filter', '  ------',
    ...CLEAN_FILTERS.map((n, i) => (n.endsWith('buffer') || n.endsWith('buffersink') ? ` .. ${n.padEnd(18)} V->|       Buffer.` : ` ${i % 2 ? 'T.' : '.S'} ${n.padEnd(18)} A->A       Some filter.`)),
    '',
  ].join('\n');
  const demuxers = ['Formats:', ' D.. = Demuxing supported', ' .E. = Muxing supported', ' ..d = Is a device', ' ---', ...ALLOWED_DEMUXERS.map((n) => (n === 'lavfi' ? ` D d ${n}  Libavfilter virtual input device` : ` D   ${n}  x`)), '', ''].join('\n');
  // Act
  const { status, report } = runChecker(cleanInput({ filters, demuxers, protocols: `${protocolList(ALLOWED_PROTOCOLS)}\n` }));
  // Assert
  assert.equal(status, 0, JSON.stringify(report));
});
