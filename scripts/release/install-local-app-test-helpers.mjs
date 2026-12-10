// Shared fixtures for the install-local-app identity tests (not a test file itself): real temp directories, fake bundles whose
// Contents/marker.txt doubles as the "build id" that the fake `cdhash` dep returns.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const roots = [];
const plist = (id, version) => `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`;
export function makeApp(dir, version, marker = version, id = 'vn.beto.editor') {
  mkdirSync(path.join(dir, 'Contents'), { recursive: true });
  writeFileSync(path.join(dir, 'Contents', 'Info.plist'), plist(id, version));
  writeFileSync(path.join(dir, 'Contents', 'marker.txt'), marker);
  return dir;
}
export const marker = (app) => readFileSync(path.join(app, 'Contents', 'marker.txt'), 'utf8');
export function setup({ installed, marker: m } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'install-identity-test-'));
  roots.push(root);
  const p = { root, src: path.join(root, 'src', 'BETO.app'), dest: path.join(root, 'Applications', 'BETO.app'), backupDir: path.join(root, 'dist', 'app-backup') };
  mkdirSync(path.join(root, 'Applications'), { recursive: true });
  if (installed) makeApp(p.dest, installed, m);
  return { ...p, backup: path.join(p.backupDir, `BETO-${installed ?? '0.1.0'}.app`) };
}
export const snapshot = (root) => {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const f = path.join(d, n); if (statSync(f).isFile()) out.push(`${path.relative(root, f)}:${readFileSync(f, 'utf8')}`); else walk(f); } };
  walk(root);
  return out;
};
export const deps = (over = {}) => ({ isRunning: () => false, verifySource: () => true, copy: (a, b) => cpSync(a, b, { recursive: true }), rename: renameSync, cdhash: marker, intact: () => true, ...over });
export const args = (p, src = p.src) => ({ src, dest: p.dest, backupDir: p.backupDir });
export const replacedCopies = (p, version = '0.1.0') => readdirSync(p.backupDir).filter((n) => new RegExp(`^BETO-${version.replaceAll('.', '\\.')}-replaced-\\d{8}T\\d{6}Z\\.app$`).test(n)).map((n) => path.join(p.backupDir, n));
export const cleanup = () => { for (const r of roots) rmSync(r, { recursive: true, force: true }); };
