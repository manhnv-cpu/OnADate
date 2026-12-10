// install-local-app, audit re-check S-06/S-07/S-08/I-1/I-2: a build is deleted only when it is the same build (CDHash) as the one that
// replaces it; otherwise it is kept as BETO-<version>-replaced-<UTC>.app. Odd inputs (name/version mismatch, non-bundle backup) are refused.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import { INTACT_ARGS, installApp, intactFromStatus, realDeps } from './install-local-app.mjs';
import { args, cleanup, deps, makeApp, marker, replacedCopies, setup, snapshot } from './install-local-app-test-helpers.mjs';

after(cleanup);
const eperm = () => Object.assign(new Error('operation not permitted'), { code: 'EPERM' });

function rollback({ installedBuild, backupBuild }) { // 0.1.0 installed, rolling back to dist/app-backup/BETO-0.1.0.app (same version)
  const p = setup({ installed: '0.1.0', marker: installedBuild });
  return { p, src: makeApp(p.backup, '0.1.0', backupBuild) };
}

test('test_installLocalApp_same_version_rollback_of_a_different_build_keeps_the_replaced_build', () => {
  const { p, src } = rollback({ installedBuild: 'build B', backupBuild: 'build A' });
  const r = installApp(args(p, src), deps());
  assert.equal(r.code, 0);
  assert.equal(marker(p.dest), 'build A');
  const kept = replacedCopies(p);
  assert.equal(kept.length, 1);
  assert.equal(marker(kept[0]), 'build B');
  assert.ok(r.message.includes(kept[0]), r.message);
  assert.equal(existsSync(`${p.dest}.old`), false);
});
test('test_installLocalApp_same_version_rollback_of_the_identical_build_deletes_the_old_copy', () => {
  const { p, src } = rollback({ installedBuild: 'build A', backupBuild: 'build A' });
  const r = installApp(args(p, src), deps());
  assert.equal(r.code, 0);
  assert.deepEqual(replacedCopies(p), []);
  assert.equal(existsSync(`${p.dest}.old`), false);
  assert.equal(r.message, '');
});
test('test_installLocalApp_unknown_cdhash_keeps_the_replaced_build_instead_of_deleting_it', () => {
  for (const cdhash of [() => null, () => { throw new Error('codesign missing'); }]) {
    const { p, src } = rollback({ installedBuild: 'build A', backupBuild: 'build A' });
    assert.equal(installApp(args(p, src), deps({ cdhash })).code, 0);
    assert.equal(replacedCopies(p).length, 1);
  }
});
test('test_installLocalApp_backup_folder_with_another_version_inside_exits_2_and_changes_nothing', () => {
  const p = setup({ installed: '0.1.0' });
  const src = makeApp(p.backup, '0.2.0'); // BETO-0.1.0.app that really holds 0.2.0
  const before = snapshot(p.root);
  const r = installApp(args(p, src), deps());
  assert.equal(r.code, 2);
  assert.match(r.message, /does not match/);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_non_bundle_at_the_backup_name_exits_2_and_is_kept', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  makeApp(p.backup, '0.1.0', 'not ours', 'com.other.app');
  const before = snapshot(p.root);
  assert.equal(installApp(args(p), deps()).code, 2);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_upgrade_over_a_different_build_backup_of_the_same_version_keeps_that_backup', () => {
  const p = setup({ installed: '0.1.0', marker: 'build B' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'build A');
  const r = installApp(args(p), deps());
  assert.equal(r.code, 0);
  assert.equal(marker(p.backup), 'build B');
  const kept = replacedCopies(p);
  assert.equal(kept.length, 1);
  assert.equal(marker(kept[0]), 'build A');
  assert.equal(existsSync(`${p.backup}.old`), false);
});
test('test_installLocalApp_upgrade_over_an_identical_build_backup_deletes_it', () => {
  const p = setup({ installed: '0.1.0', marker: 'build A' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'build A');
  assert.equal(installApp(args(p), deps()).code, 0);
  assert.deepEqual(replacedCopies(p), []);
  assert.equal(existsSync(`${p.backup}.old`), false);
});
test('test_installLocalApp_replaced_build_that_cannot_be_moved_is_left_at_old_and_reported', () => {
  const { p, src } = rollback({ installedBuild: 'build B', backupBuild: 'build A' });
  const rename = (a, b) => { if (a === `${p.dest}.old`) throw eperm(); renameSync(a, b); };
  const r = installApp(args(p, src), deps({ rename }));
  assert.equal(r.code, 0);
  assert.equal(marker(`${p.dest}.old`), 'build B');
  assert.ok(r.message.includes(`${p.dest}.old`), r.message);
});
test('test_installLocalApp_leftover_old_copy_is_reported_even_without_dest_or_for_another_version', () => {
  const first = setup(); makeApp(first.src, '0.1.1'); makeApp(`${first.dest}.old`, '0.1.0', 'only copy'); // dest missing
  const beforeFirst = snapshot(first.root);
  assert.equal(installApp(args(first), deps()).code, 1);
  assert.deepEqual(snapshot(first.root), beforeFirst);
  const other = setup({ installed: '0.1.1' }); makeApp(other.src, '0.1.2'); makeApp(path.join(other.backupDir, 'BETO-0.0.5.app.old'), '0.0.5', 'only copy');
  const beforeOther = snapshot(other.root);
  const r = installApp(args(other), deps());
  assert.equal(r.code, 1);
  assert.ok(r.message.includes('BETO-0.0.5.app.old'), r.message);
  assert.deepEqual(snapshot(other.root), beforeOther);
});
test('test_installLocalApp_new_app_kept_after_a_stuck_restore_is_not_deleted_by_the_next_run', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const stuck = (a, b) => { if (b === p.dest) throw new Error('refused'); renameSync(a, b); };
  const first = installApp(args(p), deps({ rename: stuck }));
  assert.equal(first.code, 1);
  assert.ok(first.message.includes(`${p.dest}.new`), first.message);
  assert.equal(marker(`${p.dest}.new`), '0.1.1');
  const second = installApp(args(p), deps());
  assert.equal(second.code, 1);
  assert.ok(second.message.includes(`${p.dest}.new`), second.message);
  assert.equal(marker(`${p.dest}.new`), '0.1.1');
});
test('test_installLocalApp_identical_cdhash_but_kept_side_not_intact_keeps_the_old_copy', () => {
  const notIntact = [(slot) => (x) => x !== slot, (slot) => (x) => { if (x === slot) throw new Error('codesign missing'); return true; }]; // signature check says no / cannot run
  for (const intactFor of notIntact) {
    const p = setup({ installed: '0.1.0', marker: 'build A' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'build A'); // same CDHash on both sides
    const r = installApp(args(p), deps({ intact: intactFor(p.backup) }));
    assert.equal(r.code, 0);
    const kept = replacedCopies(p);
    assert.equal(kept.length, 1);
    assert.equal(marker(kept[0]), 'build A');
    assert.equal(existsSync(`${p.backup}.old`), false);
  }
});
test('test_installLocalApp_kept_side_intact_but_failing_new_policy_is_deleted_when_cdhash_matches', () => {
  const p = setup({ installed: '0.1.0', marker: 'build A' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'build A'); // same CDHash: an older build that today's verify:dist rules reject
  const verified = [];
  const verifySource = (x) => { verified.push(x); return x !== p.backup && x !== `${p.backup}.old`; };
  const r = installApp(args(p), deps({ verifySource }));
  assert.equal(r.code, 0);
  assert.deepEqual(replacedCopies(p), []);
  assert.equal(existsSync(`${p.backup}.old`), false);
  assert.equal(r.message, '');
  // full policy runs exactly 3 times (src, staging, new dest); the kept side only gets the signature check, so no `[install-verify] exit 1` line
  assert.deepEqual(verified, [p.src, `${p.dest}.installing`, p.dest]);
});
test('test_installLocalApp_without_intact_dep_keeps_the_replaced_build', () => {
  const { p, src } = rollback({ installedBuild: 'build A', backupBuild: 'build A' }); // equal CDHashes, but nothing vouches for the signature
  const r = installApp(args(p, src), { ...deps(), intact: undefined }); // undefined = omitted: the parameter default applies, not the helper's `() => true`
  assert.equal(r.code, 0);
  assert.equal(replacedCopies(p).length, 1);
  assert.equal(marker(replacedCopies(p)[0]), 'build A');
  assert.ok(r.message.includes('replaced build kept at'), r.message);
});
test('test_installLocalApp_intact_dep_runs_codesign_verify_deep_strict_and_only_status_0_is_intact', () => {
  assert.deepEqual(INTACT_ARGS, ['--verify', '--deep', '--strict']); // --deep --strict are what catch a resource changed inside a nested framework (audit S-12)
  for (const [status, expected] of [[0, true], [1, false], [3, false], [null, false], [undefined, false]]) assert.equal(intactFromStatus(status), expected, `status ${status}`);
  for (const [status, expected] of [[0, true], [1, false], [3, false], [null, false]]) {
    const calls = [];
    const run = (cmd, argv) => { calls.push({ cmd, argv }); return { status, stdout: '', stderr: '' }; };
    assert.equal(realDeps({}, () => {}, run).intact('/x/BETO.app'), expected, `status ${status}`);
    assert.deepEqual(calls, [{ cmd: '/usr/bin/codesign', argv: ['--verify', '--deep', '--strict', '/x/BETO.app'] }]);
  }
});
