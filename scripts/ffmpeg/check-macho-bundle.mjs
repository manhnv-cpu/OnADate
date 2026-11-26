#!/usr/bin/env node
// Checks the Mach-O files of a built/bundled FFmpeg (review M5, ADR-001 macOS 13+, LGPL dynamic-link layout):
//   - LC_BUILD_VERSION minos == 13.0 for bin/* and lib/*.dylib
//   - every `otool -L` dependency lives in /usr/lib, /System or @rpath (no Homebrew / absolute paths)
//   - executables carry LC_RPATH @executable_path/../lib
// usage: node scripts/ffmpeg/check-macho-bundle.mjs [vendor/ffmpeg]   env OTOOL=<path> overrides `otool`
// exit 0 clean, 1 report {checked, violations[]}, 2 usage / cannot read or run otool.
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const EXPECTED_MINOS = '13.0';
const ALLOWED_PREFIXES = ['/usr/lib/', '/System/', '@rpath/'];
const REQUIRED_RPATH = '@executable_path/../lib';

export const parseMinos = (text) => (text.match(/LC_BUILD_VERSION[\s\S]*?minos (\S+)/) ?? [])[1] ?? null;
export const parseRpaths = (text) => [...text.matchAll(/LC_RPATH[\s\S]*?path (\S+) \(offset/g)].map((m) => m[1]);
// `otool -L` prints "<file>:" then one tab-indented "<path> (compatibility version ...)" per dependency.
export const parseDeps = (text) => text.split('\n').flatMap((l) => { const m = l.match(/^\s+(\S+) \(/); return m ? [m[1]] : []; });

/** Violations (strings) for one Mach-O file. kind = 'exe' | 'dylib'. */
export function evaluateMacho({ file, kind, minos, deps, rpaths }) {
  const violations = [];
  if (minos !== EXPECTED_MINOS) violations.push(`${file}: minos ${minos ?? 'missing'} != ${EXPECTED_MINOS}`);
  for (const dep of deps) {
    if (!ALLOWED_PREFIXES.some((p) => dep.startsWith(p))) violations.push(`${file}: dependency ${dep} is outside /usr/lib, /System, @rpath`);
  }
  if (kind === 'exe' && !rpaths.includes(REQUIRED_RPATH)) violations.push(`${file}: LC_RPATH ${REQUIRED_RPATH} missing`);
  return violations;
}

const realFiles = (dir, keep) => readdirSync(dir).filter(keep).map((n) => path.join(dir, n)).filter((f) => lstatSync(f).isFile()); // symlinks skipped

function main(argv) {
  if (argv.length > 1) { process.stderr.write('usage: check-macho-bundle.mjs [bundle-dir]\n'); return 2; }
  const root = path.resolve(argv[0] ?? 'vendor/ffmpeg');
  const otool = process.env.OTOOL ?? 'otool';
  try {
    const files = [
      ...realFiles(path.join(root, 'bin'), () => true).map((file) => ({ file, kind: 'exe' })),
      ...realFiles(path.join(root, 'lib'), (n) => n.endsWith('.dylib')).map((file) => ({ file, kind: 'dylib' })),
    ];
    const violations = files.length === 0 ? [`${root}: no Mach-O files found`] : [];
    for (const { file, kind } of files) {
      const header = execFileSync(otool, ['-l', file], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
      const libs = execFileSync(otool, ['-L', file], { encoding: 'utf8' });
      violations.push(...evaluateMacho({ file: path.relative(root, file), kind, minos: parseMinos(header), deps: parseDeps(libs), rpaths: parseRpaths(header) }));
    }
    process.stdout.write(`${JSON.stringify({ checked: files.length, violations })}\n`);
    return violations.length === 0 ? 0 : 1;
  } catch (err) {
    process.stderr.write(`cannot check ${root}: ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
