// File-system + codesign level checks for verify-dist.mjs. `run(cmd, args, opts)` -> { status, stdout, stderr } is injected.
// Each check returns { violations: string[], info?: string[] }.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { evaluateEntitlements, parseSignatureFlags, sysTool } from './verify-dist-rules.mjs';

export const MIN_MACHO_CHECKED = 23;
/** Reference app icon (electron-builder `mac.icon`); the packaged Resources icon must be byte-identical to it. */
export const REFERENCE_ICON = path.join(import.meta.dirname, '..', '..', 'build', 'icon.icns');
const MACHO_MAGIC = new Set(['cffaedfe', 'cafebabe', 'cafebabf']);

function magicOf(file) {
  const fd = openSync(file, 'r');
  try {
    const buf = Buffer.alloc(4);
    return readSync(fd, buf, 0, 4, 0) === 4 ? buf.toString('hex') : '';
  } finally {
    closeSync(fd);
  }
}

/** Regular files under `root` (lstat; symlinks are neither listed nor followed). */
export function walkRegularFiles(root) {
  const files = [];
  const visit = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = lstatSync(full);
      if (st.isDirectory()) visit(full);
      else if (st.isFile()) files.push(full);
    }
  };
  visit(root);
  return files;
}

/** [entitlements] every Mach-O in the bundle: 0 keys without the runtime flag, only jit + library-validation with it (S-01, R-05). */
export function checkEntitlements(app, run, { minChecked = MIN_MACHO_CHECKED } = {}) {
  const violations = [];
  const machos = walkRegularFiles(app).filter((f) => MACHO_MAGIC.has(magicOf(f)));
  for (const file of machos) {
    const ent = run(sysTool('codesign'), ['-d', '--entitlements', '-', '--xml', file]);
    let runtime = false;
    if (ent.status === 0 && ent.stdout.includes('<key>')) runtime = parseSignatureFlags(run(sysTool('codesign'), ['-dvv', file]).stderr).runtime;
    violations.push(...evaluateEntitlements({ file: path.relative(app, file), runtime, status: ent.status, stdout: ent.stdout }));
  }
  if (machos.length < minChecked) violations.push(`checked ${machos.length} < ${minChecked} Mach-O files (the walk cannot be trusted)`);
  return { violations, checked: machos.length, info: [`checked ${machos.length}`] };
}

/** [nested-macho] `codesign --verify --strict` on each real file in Resources/bin and Resources/lib; at least 7 real dylibs. */
export function checkNestedMacho(app, run) {
  const violations = [];
  const resources = path.join(app, 'Contents', 'Resources');
  const files = ['bin', 'lib'].flatMap((d) => (existsSync(path.join(resources, d)) ? walkRegularFiles(path.join(resources, d)) : []));
  const dylibs = files.filter((f) => f.endsWith('.dylib')).length;
  if (dylibs < 7) violations.push(`only ${dylibs} real .dylib files in Resources/lib, expected >= 7`);
  for (const file of files) {
    const r = run(sysTool('codesign'), ['--verify', '--strict', file]);
    if (r.status !== 0) violations.push(`${path.relative(resources, file)}: codesign --verify exit ${r.status} ${r.stderr.trim()}`);
  }
  return { violations, info: [`checked ${files.length} files (${dylibs} dylibs)`] };
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** [app-icon] Info.plist CFBundleIconFile names an .icns in Contents/Resources whose sha256 equals the reference build/icon.icns (T-076). */
export function checkAppIcon(app, run, reference = REFERENCE_ICON) {
  const r = run(sysTool('plutil'), ['-convert', 'json', '-o', '-', path.join(app, 'Contents', 'Info.plist')]);
  if (r.status !== 0) return { violations: [`plutil exit ${r.status} ${(r.stderr || r.stdout).trim()}`] };
  const declared = JSON.parse(r.stdout).CFBundleIconFile;
  if (typeof declared !== 'string' || declared === '') return { violations: ['Info.plist has no CFBundleIconFile'] };
  if (path.basename(declared) !== declared) return { violations: [`CFBundleIconFile ${JSON.stringify(declared)} must be a plain file name inside Resources`] };
  const name = path.extname(declared) === '' ? `${declared}.icns` : declared; // macOS resolves a bare name to name.icns
  if (path.extname(name) !== '.icns') return { violations: [`CFBundleIconFile ${declared} is not an .icns file`] };
  const file = path.join(app, 'Contents', 'Resources', name);
  const stat = lstatSync(file, { throwIfNoEntry: false }); // lstat: a symlink is not followed, same rule as walkRegularFiles
  if (!stat) return { violations: [`Resources/${name} missing (CFBundleIconFile ${declared})`] };
  if (!stat.isFile()) return { violations: [`Resources/${name} is not a regular file (symlink or directory)`] };
  if (!existsSync(reference)) return { violations: ['reference build/icon.icns missing (cannot prove the packaged icon)'] };
  const [got, want] = [sha256(file), sha256(reference)];
  return { violations: got === want ? [] : [`Resources/${name} sha256 ${got} != build/icon.icns ${want}`], info: [`Resources/${name} sha256 ${got}`] };
}

export const readBinary = (file) => readFileSync(file);
