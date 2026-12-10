// probe-startup-switches, pure part (T-098): the case table, the temp-dir diff and the per-case verdict.
// No process is launched here; the runner is covered by probe-startup-switches-runner.test.mjs with a fake app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVTOOLS_LINE, GUARD_MESSAGE, SWITCH_CASES, evaluateCase, snapshotDiff, stderrExcerpt } from './probe-startup-switches-cases.mjs';

const CTX = { dir: '/probe/case-dir', port: 45678 };
const byName = (name) => SWITCH_CASES.find((c) => c.name === name);
const NO_DIFF = { created: [], changed: [], removed: [] };
/** Observation of a run that did exactly what the guard promises: exit 1, guard line naming the switches, no effect. */
function refused(name, over = {}) {
  const names = byName(name).args(CTX).map((a) => a.split('=')[0]);
  return { code: 1, signal: null, timedOut: false, stderr: `${GUARD_MESSAGE}: ${names.join(' ')}\n`, diff: NO_DIFF, portOpenBefore: false, portOpened: false, fd4Bytes: 0, ...over };
}
const file = (rel, size) => ({ rel, type: 'file', size, sha: `sha-${size}` });
const dir = (rel) => ({ rel, type: 'dir', size: 0, sha: '' });

test('test_probeSwitches_caseTable_holds_the_eight_T096_T097_cases', () => {
  // Act
  const names = SWITCH_CASES.map((c) => c.name);
  // Assert
  assert.deepEqual(names, ['gpu-launcher', 'utility-cmd-prefix', 'renderer-cmd-prefix', 'remote-debugging-port', 'remote-debugging-pipe', 'log-file-new', 'log-file-existing', 'user-data-dir']);
});
test('test_probeSwitches_caseTable_every_case_passes_switches_only_and_paths_stay_in_case_dir', () => {
  for (const c of SWITCH_CASES) {
    // Act
    const args = c.args(CTX);
    // Assert: never an empty argv (the app would start its GUI), every element a switch, every path inside the case dir
    assert.ok(args.length > 0, c.name);
    for (const a of args) {
      assert.ok(a.startsWith('--'), `${c.name}: ${a}`);
      const value = a.includes('=') ? a.slice(a.indexOf('=') + 1) : '';
      if (value.includes('/')) assert.ok(value.startsWith(`${CTX.dir}/`), `${c.name}: ${a}`);
    }
  }
  assert.ok(byName('remote-debugging-port').args(CTX).includes('--remote-debugging-port=45678'));
  for (const n of ['gpu-launcher', 'utility-cmd-prefix', 'renderer-cmd-prefix']) assert.equal(byName(n).needs.marker, true, n);
});
test('test_probeSwitches_snapshotDiff_reports_created_changed_and_removed_entries', () => {
  // Arrange
  const before = new Map([['a.txt', file('a.txt', 3)], ['gone', dir('gone')], ['same', file('same', 1)]]);
  const after = new Map([['a.txt', file('a.txt', 0)], ['new', dir('new')], ['same', file('same', 1)]]);
  // Act
  const d = snapshotDiff(before, after);
  // Assert
  assert.deepEqual(d.created.map((e) => e.rel), ['new']);
  assert.deepEqual(d.changed.map((e) => [e.rel, e.before.size, e.after.size]), [['a.txt', 3, 0]]);
  assert.deepEqual(d.removed, ['gone']);
});
test('test_probeSwitches_evaluate_refused_run_without_effects_passes', () => {
  for (const c of SWITCH_CASES) assert.deepEqual(evaluateCase(c, refused(c.name), CTX).violations, [], c.name);
});
test('test_probeSwitches_evaluate_wrong_exit_signal_or_timeout_fails', () => {
  const c = byName('gpu-launcher');
  assert.match(evaluateCase(c, refused(c.name, { code: 0 }), CTX).violations.join('|'), /exit 0, expected 1/);
  assert.match(evaluateCase(c, refused(c.name, { code: null, signal: 'SIGTRAP' }), CTX).violations.join('|'), /signal SIGTRAP, expected exit 1/);
  assert.match(evaluateCase(c, refused(c.name, { timedOut: true }), CTX).violations.join('|'), /still running at the timeout/);
});
test('test_probeSwitches_evaluate_missing_guard_line_or_unnamed_switch_fails', () => {
  const c = byName('log-file-new');
  assert.match(evaluateCase(c, refused(c.name, { stderr: '' }), CTX).violations.join('|'), /stderr lacks "BETO refused command-line switches"/);
  const partial = refused(c.name, { stderr: `${GUARD_MESSAGE}: --enable-logging\n` });
  assert.deepEqual(evaluateCase(c, partial, CTX).violations, ['guard line does not name --log-file']);
});
test('test_probeSwitches_evaluate_marker_created_by_launcher_prefix_fails', () => {
  const c = byName('renderer-cmd-prefix');
  const r = evaluateCase(c, refused(c.name, { diff: { ...NO_DIFF, created: [file('marker-123', 0)] } }), CTX);
  assert.deepEqual(r.violations, ['unexpected new file marker-123 (0 bytes)']);
});
test('test_probeSwitches_evaluate_debug_port_open_devtools_line_or_busy_port_fails', () => {
  const c = byName('remote-debugging-port');
  assert.deepEqual(evaluateCase(c, refused(c.name, { portOpened: true }), CTX).violations, ['127.0.0.1:45678 accepted a connection']);
  const line = refused(c.name);
  line.stderr += `${DEVTOOLS_LINE} on ws://127.0.0.1:45678/devtools/browser/x\n`;
  assert.deepEqual(evaluateCase(c, line, CTX).violations, ['stderr has "DevTools listening"']);
  assert.match(evaluateCase(c, refused(c.name, { portOpenBefore: true }), CTX).violations.join('|'), /in use before launch/);
});
test('test_probeSwitches_evaluate_debug_pipe_reply_on_fd4_fails', () => {
  const c = byName('remote-debugging-pipe');
  assert.deepEqual(evaluateCase(c, refused(c.name, { fd4Bytes: 120 }), CTX).violations, ['fd4 returned 120 bytes']);
});
test('test_probeSwitches_evaluate_log_file_new_allows_only_an_empty_log_file', () => {
  const c = byName('log-file-new');
  const created = (...entries) => refused(c.name, { diff: { ...NO_DIFF, created: entries } });
  // known residual (T-097): file created, 0 bytes
  const ok = evaluateCase(c, created(file('log.txt', 0)), CTX);
  assert.deepEqual(ok.violations, []);
  assert.deepEqual(ok.info, ['known residual: log.txt created (0 bytes)']);
  assert.deepEqual(evaluateCase(c, refused(c.name), CTX).info, ['known residual not observed']);
  // anything beyond it is a new effect
  assert.deepEqual(evaluateCase(c, created(file('log.txt', 40)), CTX).violations, ['unexpected new file log.txt (40 bytes)']);
  assert.deepEqual(evaluateCase(c, created(file('log.txt', 0), file('other.log', 0)), CTX).violations, ['unexpected new file other.log (0 bytes)']);
});
test('test_probeSwitches_evaluate_log_file_existing_allows_only_truncation', () => {
  const c = byName('log-file-existing');
  const changed = (after) => refused(c.name, { diff: { ...NO_DIFF, changed: [{ rel: 'existing.txt', before: file('existing.txt', 38), after }] } });
  const ok = evaluateCase(c, changed(file('existing.txt', 0)), CTX);
  assert.deepEqual(ok.violations, []);
  assert.deepEqual(ok.info, ['known residual: existing.txt truncated to 0 bytes']);
  assert.deepEqual(evaluateCase(c, changed(file('existing.txt', 12)), CTX).violations, ['unexpected change of existing.txt (38 -> 12 bytes)']);
  assert.deepEqual(evaluateCase(c, refused(c.name, { diff: { ...NO_DIFF, removed: ['existing.txt'] } }), CTX).violations, ['unexpected removal of existing.txt']);
});
test('test_probeSwitches_evaluate_user_data_dir_allows_only_the_empty_dir_chain', () => {
  const c = byName('user-data-dir');
  const created = (...entries) => refused(c.name, { diff: { ...NO_DIFF, created: entries } });
  const ok = evaluateCase(c, created(dir('udd'), dir('udd/a'), dir('udd/a/b')), CTX);
  assert.deepEqual(ok.violations, []);
  assert.deepEqual(ok.info, ['known residual: created empty dirs udd, udd/a, udd/a/b']);
  assert.deepEqual(evaluateCase(c, created(dir('udd'), dir('udd/a'), dir('udd/a/b'), file('udd/a/b/Local State', 2)), CTX).violations, ['unexpected new file udd/a/b/Local State (2 bytes)']);
  assert.deepEqual(evaluateCase(c, created(file('udd', 0)), CTX).violations, ['unexpected new file udd (0 bytes)']);
});
test('test_probeSwitches_snapshotDiff_same_size_rewrite_is_a_change_via_sha', () => {
  // Arrange: a log refilled to the same 38 bytes with other content (review M2 mC)
  const before = new Map([['existing.txt', { rel: 'existing.txt', type: 'file', size: 38, sha: 'aaa' }]]);
  const after = new Map([['existing.txt', { rel: 'existing.txt', type: 'file', size: 38, sha: 'bbb' }]]);
  // Act
  const d = snapshotDiff(before, after);
  // Assert
  assert.deepEqual(d.changed.map((e) => e.rel), ['existing.txt']);
  assert.deepEqual(evaluateCase(byName('log-file-existing'), refused('log-file-existing', { diff: d }), CTX).violations, ['unexpected change of existing.txt (38 -> 38 bytes)']);
});
test('test_probeSwitches_stderrExcerpt_keeps_head_and_tail_capped_and_without_control_chars', () => {
  // Arrange
  const lines = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', `${'x'.repeat(300)}`, 'esc \u001b[31mred\u0007'];
  // Act
  const short = stderrExcerpt('only line\n\n');
  const long = stderrExcerpt(lines.join('\n'));
  // Assert: at most 5 lines (first 2, a gap marker, last 2), each at most 200 chars + ellipsis, control chars replaced
  assert.deepEqual(short, ['only line']);
  assert.deepEqual(long.slice(0, 3), ['l1', 'l2', '… 4 more lines']);
  assert.equal(long.length, 5);
  assert.equal(long[3], `${'x'.repeat(200)}…`);
  assert.equal(long[4], 'esc ?[31mred?');
});
