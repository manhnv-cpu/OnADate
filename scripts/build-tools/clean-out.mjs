// Removes the repo's own `out/` build folder (replaces a typed `rm -rf out`).
// Refuses any target other than `<repoRoot>/out`, so a wrong argument can never delete anything else.
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, '..', '..');

/** Deletes `<repoRoot>/out`. `target` defaults to that folder; any other path throws and nothing is deleted. */
export function cleanOut({ repoRoot = DEFAULT_REPO_ROOT, target } = {}) {
  const outDir = join(resolve(repoRoot), 'out');
  const requested = target === undefined ? outDir : resolve(target);
  if (requested !== outDir) throw new Error(`refusing to delete ${requested}: only ${outDir} may be cleaned`);
  rmSync(outDir, { recursive: true, force: true });
  return outDir;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const removed = cleanOut({ target: process.argv[2] });
    process.stdout.write(`cleaned ${removed}\n`);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  }
}
