// Small JSON files owned by main (settings.json, recent-projects.json): safe read, atomic write, writes serialised per file.
// Only main ever names these paths (appPaths().userData); the renderer cannot address them.
import { lstatSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { writeFileAtomic } from '../project/atomic-write';
import { errnoCode } from '../project/io-errors';
import { parseJson, readRegularFile } from '../project/project-file-service';

const MAX_BYTES = 1024 * 1024;

export type JsonRead = { kind: 'missing' } | { kind: 'corrupt' } | { kind: 'ok'; value: unknown };

/** ENOENT -> missing; unreadable content (bad JSON, not a regular file, too big) -> corrupt; other errno (EACCES...) throws. */
export async function readJsonFile(file: string): Promise<JsonRead> {
  try {
    const parsed = parseJson(await readRegularFile(file, MAX_BYTES));
    return parsed.ok ? { kind: 'ok', value: parsed.value } : { kind: 'corrupt' };
  } catch (err) {
    const code = errnoCode(err);
    if (code === 'ENOENT') return { kind: 'missing' };
    if (code === 'EISDIR' || code === 'EFBIG' || code === 'ELOOP') return { kind: 'corrupt' };
    throw err;
  }
}

/** Startup-only synchronous read (settings snapshot): the parsed value of a regular file within the cap, else undefined. Never throws. */
export function readJsonFileSync(file: string): unknown {
  try {
    const st = lstatSync(file);
    if (!st.isFile() || st.size > MAX_BYTES) return undefined;
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch {
    return undefined;
  }
}

export async function writeJsonFile(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** Runs tasks one after another so two read-modify-write cycles on the same file cannot interleave. */
export function createSerialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}
