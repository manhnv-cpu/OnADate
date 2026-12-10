// install-local-app recovery paths (review M2, L1, L2, L5; audit S-01..S-04): the old app and the old backup are moved aside,
// never deleted before the new app is in place; a failed restore keeps the new app and names where the old one is.
// Real temp directories; only the running-check, the signature verification and the failing renames are fakes.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { installApp } from './install-local-app.mjs';

const roots = [];
const plist = (version) => `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>vn.beto.editor</string><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`;
function makeApp(dir, version, marker = version) {
  mkdirSync(path.join(dir, 'Contents'), { recursive: true });
  writeFileSync(path.join(dir, 'Contents', 'Info.plist'), plist(version));
  writeFileSync(path.join(dir, 'Contents', 'marker.txt'), marker);
  return dir;
}
function setup({ installed } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'install-recovery-test-'));
  roots.push(root);
  const p = { root, src: path.join(root, 'src', 'BETO.app'), dest: path.join(root, 'Applications', 'BETO.app'), backupDir: path.join(root, 'dist', 'app-backup') };
  mkdirSync(path.join(root, 'Applications'), { recursive: true });
  if (installed) makeApp(p.dest, installed);
  return { ...p, backup: path.join(p.backupDir, `BETO-${installed ?? '0.1.0'}.app`) };
}
const snapshot = (root) => {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const f = path.join(d, n); if (statSync(f).isFile()) out.push(`${path.relative(root, f)}:${readFileSync(f, 'utf8')}`); else walk(f); } };
  walk(root);
  return out;
};
const deps = (over = {}) => ({ isRunning: () => false, verifySource: () => true, copy: (a, b) => cpSync(a, b, { recursive: true }), rename: renameSync, ...over });
const marker = (app) => readFileSync(path.join(app, 'Contents', 'marker.txt'), 'utf8');
const eperm = () => Object.assign(new Error('operation not permitted'), { code: 'EPERM' });
const args = (p, src = p.src) => ({ src, dest: p.dest, backupDir: p.backupDir });
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

function sameVersionSetup() {
  const p = setup({ installed: '0.1.0' });
  return { p, src: makeApp(p.backup, '0.1.0', 'from backup') }; // rolling back to the backup of the version that is installed
}

test('test_installLocalApp_same_version_reinstall_when_dest_cannot_move_exits_3_and_keeps_installed_app', () => {
  const { p, src } = sameVersionSetup();
  const before = snapshot(p.root);
  const r = installApp(args(p, src), deps({ rename: (a, b) => { if (a === p.dest) throw eperm(); renameSync(a, b); } }));
  assert.equal(r.code, 3);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_same_version_reinstall_final_rename_failure_restores_installed_app', () => {
  const { p, src } = sameVersionSetup();
  const before = snapshot(p.root);
  const r = installApp(args(p, src), deps({ rename: (a, b) => { if (b === p.dest && a.endsWith('.installing')) throw new Error('boom'); renameSync(a, b); } }));
  assert.equal(r.code, 1);
  assert.match(r.message, /boom/);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_same_version_reinstall_success_installs_backup_and_leaves_no_old_copy', () => {
  const { p, src } = sameVersionSetup();
  const r = installApp(args(p, src), deps());
  assert.equal(r.code, 0);
  assert.equal(marker(p.dest), 'from backup');
  assert.equal(marker(src), 'from backup');
  assert.equal(existsSync(`${p.dest}.old`), false);
  assert.equal(r.backup, null);
});
test('test_installLocalApp_upgrade_success_leaves_no_old_copies_beside_dest_or_backup', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'older backup');
  const r = installApp(args(p), deps());
  assert.equal(r.code, 0);
  assert.equal(marker(r.backup), '0.1.0');
  assert.equal(existsSync(`${p.dest}.old`), false);
  assert.equal(existsSync(`${p.backup}.old`), false);
});
test('test_installLocalApp_backup_move_failure_keeps_the_previous_same_version_backup', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'previous backup');
  const before = snapshot(p.root);
  const r = installApp(args(p), deps({ rename: (a, b) => { if (a === p.dest) throw eperm(); renameSync(a, b); } }));
  assert.equal(r.code, 3);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_final_rename_failure_puts_old_app_and_previous_backup_back', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'previous backup');
  const before = snapshot(p.root);
  const r = installApp(args(p), deps({ rename: (a, b) => { if (b === p.dest && a.endsWith('.installing')) throw new Error('boom'); renameSync(a, b); } }));
  assert.equal(r.code, 1);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_restore_failure_keeps_new_app_and_names_where_the_old_app_is', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const rename = (a, b) => {
    if (b === p.dest && a.endsWith('.installing')) throw new Error('boom');
    if (b === p.dest && a === p.backup) throw new Error('restore refused');
    renameSync(a, b);
  };
  const r = installApp(args(p), deps({ rename }));
  assert.equal(r.code, 1);
  assert.match(r.message, /boom/, 'the original error is kept');
  assert.ok(r.message.includes(p.backup), `old app location missing: ${r.message}`);
  assert.ok(r.message.includes(`${p.dest}.new`), `new app location missing: ${r.message}`);
  assert.equal(marker(p.backup), '0.1.0');
  assert.equal(marker(`${p.dest}.new`), '0.1.1');
});
test('test_installLocalApp_verify_failure_after_final_rename_restores_old_app', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const before = snapshot(p.root);
  const r = installApp(args(p), deps({ verifySource: (x) => x !== p.dest }));
  assert.equal(r.code, 1);
  assert.match(r.message, /installed copy failed verification/);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_src_reached_through_a_symlink_is_still_recognised_as_the_backup', () => {
  const { p } = sameVersionSetup();
  symlinkSync(p.backupDir, path.join(p.root, 'link'));
  const r = installApp(args(p, path.join(p.root, 'link', 'BETO-0.1.0.app')), deps());
  assert.equal(r.code, 0);
  assert.equal(marker(p.backup), 'from backup');
  assert.equal(marker(p.dest), 'from backup');
});
test('test_installLocalApp_beto_started_during_the_copy_is_refused_before_any_move', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const before = snapshot(p.root);
  let calls = 0;
  const r = installApp(args(p), deps({ isRunning: () => (calls += 1) > 1 }));
  assert.equal(r.code, 1);
  assert.match(r.message, /running/);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_leftover_old_copy_from_a_failed_run_is_refused_and_not_deleted', () => {
  for (const leftover of ['dest', 'backup']) {
    const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1'); makeApp(p.backup, '0.1.0', 'previous backup');
    const old = makeApp(`${leftover === 'dest' ? p.dest : p.backup}.old`, '0.0.9', 'only copy');
    const before = snapshot(p.root);
    const r = installApp(args(p), deps());
    assert.equal(r.code, 1, leftover);
    assert.ok(r.message.includes(old), leftover);
    assert.deepEqual(snapshot(p.root), before, leftover);
  }
});
test('test_installLocalApp_source_that_is_the_staging_path_exits_2_and_is_not_deleted', () => {
  const p = setup({ installed: '0.1.0' });
  const staging = makeApp(`${p.dest}.installing`, '0.1.1');
  const before = snapshot(p.root);
  assert.equal(installApp(args(p, staging), deps()).code, 2);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_staging_cleanup_failure_after_a_clean_undo_exits_1_and_names_the_staging_path', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const remove = (x) => { if (existsSync(x) && x.endsWith('.installing')) throw eperm(); rmSync(x, { recursive: true, force: true }); };
  const r = installApp(args(p), deps({ verifySource: (x) => x !== p.dest, remove }));
  assert.equal(r.code, 1);
  assert.match(r.message, /installed copy failed verification/);
  assert.ok(r.message.includes(`${p.dest}.installing`), r.message);
  assert.equal(marker(p.dest), '0.1.0');
});
