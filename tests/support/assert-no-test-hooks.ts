// Gate: a production build must not contain the e2e test hooks (window.__betoTest, globalThis.__betoMainTest, __TEST_HOOKS__).
// Run after `electron-vite build`: `npm run check:test-hooks` (CI `verify` job and the `dist` script). Node-only, no ripgrep/grep.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKER = /__beto(Main)?Test|__TEST_HOOKS__/;

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

/** Files under `dir` that contain a test hook marker. Throws when there is no build output to check. */
export function findTestHookLeaks(dir: string): string[] {
  if (!existsSync(dir)) throw new Error(`no build output at ${dir}: run the build first`);
  return [...walk(dir)].filter((file) => MARKER.test(readFileSync(file, 'utf8')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = resolve(process.argv[2] ?? 'out');
  try {
    const leaks = findTestHookLeaks(out);
    if (leaks.length > 0) {
      process.stderr.write(`test hooks found in a production build:\n${leaks.join('\n')}\n`);
      process.exit(1);
    }
    process.stdout.write(`no test hooks in ${out}\n`);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  }
}
