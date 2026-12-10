// install-local-app: staging copy + backup + rename, on real temp directories (fs.cpSync / fs.renameSync); only the
// running-check and the signature verification are fakes. Layout per test: <root>/{src,Applications,dist/app-backup}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { installApp, readBundleVersion } from './install-local-app.mjs';

const roots = [];
const plist = (id, version) => `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`;
function makeApp(dir, version, { id = 'vn.beto.editor', marker = version } = {}) {
  mkdirSync(path.join(dir, 'Contents'), { recursive: true });
  writeFileSync(path.join(dir, 'Contents', 'Info.plist'), plist(id, version));
  writeFileSync(path.join(dir, 'Contents', 'marker.txt'), marker);
  return dir;
}
function setup({ installed } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'install-app-test-'));
  roots.push(root);
  const p = { root, src: path.join(root, 'src', 'BETO.app'), dest: path.join(root, 'Applications', 'BETO.app'), backupDir: path.join(root, 'dist', 'app-backup') };
  mkdirSync(path.join(root, 'Applications'), { recursive: true });
  if (installed) makeApp(p.dest, installed);
  return p;
}
const eperm = () => Object.assign(new Error('operation not permitted'), { code: 'EPERM' });
// files + contents only: an empty backup directory left behind is not a change worth failing on
const snapshot = (root) => {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const f = path.join(d, n); const st = statSync(f); if (st.isFile()) out.push(`${path.relative(root, f)}:${readFileSync(f, 'utf8')}`); else walk(f); } };
  walk(root);
  return out;
};
const deps = (over = {}) => ({ isRunning: () => false, verifySource: () => true, copy: (a, b) => cpSync(a, b, { recursive: true }), rename: renameSync, ...over });
const marker = (app) => readFileSync(path.join(app, 'Contents', 'marker.txt'), 'utf8');
test.after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

test('test_installLocalApp_running_beto_refuses_and_changes_nothing', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const before = snapshot(p.root);
  assert.equal(installApp(p, deps({ isRunning: () => true })).code, 1);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_existing_app_moved_to_backup_named_by_version_then_new_installed', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const r = installApp(p, deps());
  assert.equal(r.code, 0);
  assert.equal(r.backup, path.join(p.backupDir, 'BETO-0.1.0.app'));
  assert.equal(marker(p.dest), '0.1.1');
  assert.equal(marker(r.backup), '0.1.0');
  assert.equal(existsSync(`${p.dest}.installing`), false);
});
test('test_installLocalApp_first_install_has_no_backup', () => {
  const p = setup(); makeApp(p.src, '0.1.0');
  const r = installApp(p, deps());
  assert.equal(r.code, 0);
  assert.equal(r.backup, null);
  assert.equal(marker(p.dest), '0.1.0');
});
test('test_installLocalApp_same_version_backup_is_replaced', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  makeApp(path.join(p.backupDir, 'BETO-0.1.0.app'), '0.1.0', { marker: 'old backup' });
  assert.equal(installApp(p, deps()).code, 0);
  assert.equal(marker(path.join(p.backupDir, 'BETO-0.1.0.app')), '0.1.0');
});
test('test_installLocalApp_reinstall_from_backup_of_same_version_keeps_source', () => {
  const p = setup({ installed: '0.1.0' });
  const backupSrc = makeApp(path.join(p.backupDir, 'BETO-0.1.0.app'), '0.1.0', { marker: 'from backup' });
  const r = installApp({ ...p, src: backupSrc }, deps());
  assert.equal(r.code, 0);
  assert.equal(marker(backupSrc), 'from backup');
  assert.equal(marker(p.dest), 'from backup');
});
test('test_installLocalApp_stale_file_in_old_install_absent_after_install', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  writeFileSync(path.join(p.dest, 'Contents', 'stale.txt'), 'x');
  const r = installApp(p, deps());
  assert.equal(r.code, 0);
  assert.equal(existsSync(path.join(p.dest, 'Contents', 'stale.txt')), false);
  assert.equal(existsSync(path.join(r.backup, 'Contents', 'stale.txt')), true);
});
test('test_installLocalApp_source_failing_verify_exits_1_and_changes_nothing', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const before = snapshot(p.root);
  assert.equal(installApp(p, deps({ verifySource: () => false })).code, 1);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_rollback_source_failing_verify_exits_1', () => {
  const p = setup({ installed: '0.1.1' });
  const src = makeApp(path.join(p.backupDir, 'BETO-0.1.0.app'), '0.1.0');
  const before = snapshot(p.root);
  assert.equal(installApp({ ...p, src }, deps({ verifySource: () => false })).code, 1);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_staging_failing_verify_exits_1_and_changes_nothing', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const before = snapshot(p.root);
  assert.equal(installApp(p, deps({ verifySource: (x) => !x.endsWith('.installing') })).code, 1);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_eperm_on_dest_dir_exits_3_and_changes_nothing', () => {
  for (const failing of ['copy', 'backup-rename']) {
    const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
    const before = snapshot(p.root);
    const over = failing === 'copy'
      ? { copy: () => { throw eperm(); } }
      : { rename: (a, b) => { if (a === p.dest) throw eperm(); renameSync(a, b); } };
    assert.equal(installApp(p, deps(over)).code, 3, failing);
    assert.deepEqual(snapshot(p.root), before, failing);
  }
});
test('test_installLocalApp_leftover_staging_is_removed_before_copy', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  makeApp(`${p.dest}.installing`, '0.0.9'); writeFileSync(path.join(`${p.dest}.installing`, 'Contents', 'leftover.txt'), 'x');
  assert.equal(installApp(p, deps()).code, 0);
  assert.equal(existsSync(path.join(p.dest, 'Contents', 'leftover.txt')), false);
  assert.equal(marker(p.dest), '0.1.1');
});
test('test_installLocalApp_final_rename_failure_restores_old_app', () => {
  const p = setup({ installed: '0.1.0' }); makeApp(p.src, '0.1.1');
  const rename = (a, b) => { if (b === p.dest && a.endsWith('.installing')) throw new Error('boom'); renameSync(a, b); };
  assert.equal(installApp(p, deps({ rename })).code, 1);
  assert.equal(marker(p.dest), '0.1.0');
  assert.equal(existsSync(`${p.dest}.installing`), false);
});
test('test_installLocalApp_dest_not_beto_bundle_exits_2_and_changes_nothing', () => {
  // dest = the Applications folder itself (a typo), then a BETO.app that belongs to another bundle id
  const p = setup(); makeApp(p.src, '0.1.1');
  writeFileSync(path.join(p.root, 'Applications', 'other.txt'), 'keep');
  let before = snapshot(p.root);
  assert.equal(installApp({ ...p, dest: path.join(p.root, 'Applications') }, deps()).code, 2);
  assert.deepEqual(snapshot(p.root), before);
  makeApp(p.dest, '0.1.0', { id: 'com.other.app' });
  before = snapshot(p.root);
  assert.equal(installApp(p, deps()).code, 2);
  assert.deepEqual(snapshot(p.root), before);
});
test('test_installLocalApp_version_with_slash_exits_2', () => {
  const p = setup(); makeApp(p.src, '../../x');
  assert.equal(installApp(p, deps()).code, 2);
  assert.equal(existsSync(p.dest), false);
});
test('test_installLocalApp_source_without_info_plist_exits_2', () => {
  const p = setup(); mkdirSync(path.join(p.src, 'Contents'), { recursive: true });
  assert.equal(installApp(p, deps()).code, 2);
  assert.equal(existsSync(p.dest), false);
});
test('test_installLocalApp_readBundleVersion_reads_CFBundleShortVersionString', () => {
  assert.equal(readBundleVersion(plist('vn.beto.editor', '0.1.1')), '0.1.1');
  assert.equal(readBundleVersion(plist('vn.beto.editor', '0.1.1 x')), null);
  assert.equal(readBundleVersion('<plist><dict></dict></plist>'), null);
});
