// recent-projects.json: { schemaVersion: 1, items: { path, name, lastOpenedAt }[] }, newest first, at most 20.
// Only main adds entries (after a project opened or saved successfully, with the canonical path); the renderer can only
// remove one. `has()` is what makes a path trusted for project:open after the session grants are gone.
import { existsSync, statSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ok } from '@shared/app-error';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import type { RecentProject } from '@shared/project/project-types';
import { log } from '../logging/logger';
import { errnoCode, mapIoError } from '../project/io-errors';
import { canonicalPath } from '../security/path-guard';
import { createSerialQueue, readJsonFile, writeJsonFile } from './json-file';

export const MAX_RECENT = 20;
/** S-04: 20 entries x (path + name) must stay far below the 1 MiB read cap of json-file.ts, or one huge name would make the list unreadable. */
export const MAX_NAME_CHARS = 256;
const LIST_VERSION = 1;
type Stored = Omit<RecentProject, 'exists'>;
type Parsed = { kind: 'ok'; items: Stored[] } | { kind: 'newer'; version: number } | { kind: 'unknown' };

/** R3: only a list this app version understands (schemaVersion 1) is read; a newer one must survive untouched. */
function parseList(value: unknown): Parsed {
  const version = typeof value === 'object' && value !== null ? (value as { schemaVersion?: unknown }).schemaVersion : undefined;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { kind: 'unknown' };
  return version === LIST_VERSION ? { kind: 'ok', items: parseItems(value) } : { kind: 'newer', version };
}

/** N-02: bound the input before spreading it (512 UTF-16 units always hold >= 256 code points; a split surrogate falls past 256 and is dropped). */
const clampName = (name: string): string => [...name.slice(0, MAX_NAME_CHARS * 2)].slice(0, MAX_NAME_CHARS).join('');

function parseItems(value: unknown): Stored[] {
  const items = (value as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  const out: Stored[] = [];
  for (const raw of items) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { path, name, lastOpenedAt } = raw as Record<string, unknown>;
    if (typeof path === 'string' && isAbsolute(path) && typeof name === 'string' && typeof lastOpenedAt === 'string') out.push({ path, name: clampName(name), lastOpenedAt });
  }
  return out.slice(0, MAX_RECENT);
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile(); // follows links: a dangling link or a directory is "not found"
  } catch {
    return false;
  }
}

export interface RecentFsOps {
  /** Test seam for the move-aside step (default: fs.promises.rename). */
  rename?: typeof rename;
}

export function createRecentProjects(file: string, ops: RecentFsOps = {}) {
  const move = ops.rename ?? rename;
  const serial = createSerialQueue();
  /**
   * Keeps the FIRST moved-aside copy: a second damaged file must not replace the evidence of the first. When the move itself
   * fails (L7) the error propagates: add/remove then fail instead of overwriting a file nobody has saved a copy of.
   */
  const moveAside = async (suffix: string): Promise<void> => {
    if (existsSync(`${file}${suffix}`)) return;
    try {
      await move(file, `${file}${suffix}`);
    } catch (err) {
      if (errnoCode(err) === 'ENOENT') return; // already gone
      log.warn('recent list could not be moved aside', { reason: errnoCode(err) });
      throw err;
    }
  };
  /**
   * Missing file -> empty list. A damaged or not-understood file (unknown or newer schemaVersion) is first moved to
   * `<file>.corrupt` / `<file>.v<N>.bak` so the next write cannot destroy it. A read error such as EACCES propagates:
   * add/remove must not replace a good list they merely failed to read (M4).
   */
  const load = async (): Promise<Stored[]> => {
    const r = await readJsonFile(file);
    if (r.kind === 'missing') return [];
    const parsed: Parsed = r.kind === 'ok' ? parseList(r.value) : { kind: 'unknown' };
    if (parsed.kind === 'ok') return parsed.items;
    log.warn(parsed.kind === 'newer' ? 'recent list is from a newer version and was moved aside' : 'recent list is damaged and was moved aside');
    await moveAside(parsed.kind === 'newer' ? `.v${parsed.version}.bak` : '.corrupt');
    return [];
  };
  const loadForDisplay = async (): Promise<Stored[]> => {
    try {
      return await serial(load);
    } catch (err) {
      log.warn('recent list could not be read', { reason: errnoCode(err) });
      return [];
    }
  };
  const save = (items: Stored[]): Promise<void> => writeJsonFile(file, { schemaVersion: LIST_VERSION, items });

  return {
    async list(): Promise<RecentProject[]> {
      return (await loadForDisplay()).map((item) => ({ ...item, exists: isFile(item.path) }));
    },
    add(path: string, name: string): Promise<void> {
      return serial(async () => {
        const rest = (await load()).filter((i) => i.path !== path);
        await save([{ path, name: clampName(name), lastOpenedAt: new Date().toISOString() }, ...rest].slice(0, MAX_RECENT));
      });
    },
    remove(path: string): Promise<void> {
      return serial(async () => {
        const canonical = canonicalPath(path);
        const items = await load();
        const kept = items.filter((i) => i.path !== path && i.path !== canonical);
        if (kept.length !== items.length) await save(kept);
      });
    },
    async has(path: string): Promise<boolean> {
      return (await loadForDisplay()).some((i) => i.path === path);
    },
  };
}

/** recent:remove body: a failure becomes a typed error and one log line with the errno, never the path inside the message (S-03). */
export async function removeRecentResult(recent: { remove(path: string): Promise<void> }, path: string): Promise<Result<IpcChannels['recent:remove']['res']>> {
  try {
    await recent.remove(path);
    return ok({});
  } catch (err) {
    log.warn('recent:remove failed', { reason: errnoCode(err) });
    return mapIoError(err);
  }
}

export type RecentProjects = ReturnType<typeof createRecentProjects>;

// Process-wide list bound to userData/recent-projects.json (project-ipc and settings-ipc share it).
let active: { dir: string; list: RecentProjects } | null = null;
export function configureRecent(userDataDir: string): RecentProjects {
  if (active?.dir !== userDataDir) active = { dir: userDataDir, list: createRecentProjects(join(userDataDir, 'recent-projects.json')) };
  return active.list;
}
