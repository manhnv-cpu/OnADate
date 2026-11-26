// C-1 (security audit T-014): the filters only tests need sit between machine-readable markers in configure-flags.txt, so P08
// can assert that no app graph uses them. The parser must still treat those lines as enabled, and fail closed on broken markers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parsePolicy } from './buildconf-rules.mjs';
import { HERE } from './buildconf-test-fixtures.mjs';

const FLAGS_TEXT = readFileSync(path.join(HERE, 'configure-flags.txt'), 'utf8');
const BEGIN = '# @test-only-begin';
const END = '# @test-only-end';
const policyOf = (lines) => parsePolicy(lines.join('\n'));
const GOOD = ['--disable-filters', '--enable-filter=scale', BEGIN, '--enable-filter=ssim', '--enable-filter=pan', END, '--enable-filter=settb'];

test('test_filterPolicy_test_only_block_equals_ssim_aevalsrc_sine_testsrc2_pan', () => {
  // Arrange + Act
  const policy = parsePolicy(FLAGS_TEXT);
  // Assert
  assert.deepEqual([...policy.testOnlyFilters].sort(), ['aevalsrc', 'pan', 'sine', 'ssim', 'testsrc2']);
  assert.ok(!policy.testOnlyFilters.has('settb'), 'settb stays outside the block (P12 may use it)');
  for (const name of policy.testOnlyFilters) assert.ok(policy.filters.has(name), `${name} must still be an enabled filter`);
  assert.ok(policy.filters.has('settb'));
});

test('test_filterPolicy_markers_appear_exactly_once_each_in_configure_flags', () => {
  // Arrange
  const lines = FLAGS_TEXT.split('\n').map((l) => l.trim());
  // Assert
  assert.equal(lines.filter((l) => l === BEGIN).length, 1);
  assert.equal(lines.filter((l) => l === END).length, 1);
  assert.equal(lines.filter((l) => l.includes('@test-only')).length, 2, 'no other line may mention the marker');
});

test('test_filterPolicy_block_parsed_from_well_formed_text_and_comments_inside_are_ignored', () => {
  // Arrange + Act
  const policy = policyOf([...GOOD.slice(0, 4), '# a comment inside the block', ...GOOD.slice(4)]);
  // Assert
  assert.deepEqual([...policy.testOnlyFilters].sort(), ['pan', 'ssim']);
  assert.deepEqual([...policy.filters].sort(), ['pan', 'scale', 'settb', 'ssim', 'buffer', 'abuffer', 'buffersink', 'abuffersink'].sort());
});

test('test_filterPolicy_broken_markers_throw_policy_error_fail_closed', () => {
  const broken = {
    'no markers': GOOD.filter((l) => !l.startsWith('# @test-only')),
    'begin only': GOOD.filter((l) => l !== END),
    'end only': GOOD.filter((l) => l !== BEGIN),
    'end before begin': ['--disable-filters', END, '--enable-filter=ssim', BEGIN],
    'two blocks': [...GOOD, BEGIN, '--enable-filter=sine', END],
    'nested begin': ['--disable-filters', BEGIN, '--enable-filter=ssim', BEGIN, '--enable-filter=pan', END, END],
    'typo in marker': GOOD.map((l) => (l === BEGIN ? '# @test-only-start' : l)),
    'marker with trailing text': GOOD.map((l) => (l === END ? `${END} now` : l)),
    'empty block': ['--disable-filters', BEGIN, END],
    'non-filter flag inside block': ['--disable-filters', BEGIN, '--enable-filter=ssim', '--enable-demuxer=hls', END],
  };
  for (const [name, lines] of Object.entries(broken)) {
    assert.throws(() => policyOf(lines), /test-only/i, name);
  }
});
