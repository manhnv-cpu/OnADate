// Autosave records: `<autosaveDir>/<projectId>.json` = { originalPath, savedAt, project } (DATABASE_DESIGN "Dữ liệu cục bộ").
// The directory is app-owned (never addressable by a renderer path); the file name is built here from a validated uuid.
// A record is deleted by a successful manual save or by an explicit discard. Recovery runs the same migrate + validate
// pipeline as opening a file, so an autosave written by an older app still loads.
import { mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { MigrationRegistry } from '@shared/project-migrations';
import type { ProjectV1 } from '@shared/project/project-types';
import { createSerialQueue } from '../settings/json-file';
import { resolveAssets } from './asset-resolver';
import { writeFileAtomic } from './atomic-write';
import { errnoCode, mapIoError } from './io-errors';
import { checkProjectDocument, parseJson, readRegularFile } from './project-file-service';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Read cap, and the write cap too (S-02): a record main refuses to write is one it could never read back. */
const MAX_RECORD_BYTES = 64 * 1024 * 1024;
/** Retention (M5): at most 50 records, none older than 30 days. Applied by listRecovery at startup and by writeAutosave (S-02). */
export const MAX_AUTOSAVE_RECORDS = 50;
export const AUTOSAVE_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_GRANTED_MEDIA = 5000;

export interface RecoveryEntry {
  projectId: string;
  originalPath: string | null;
  autosavePath: string;
  savedAt: string;
}
interface RawRecord {
  originalPath: string | null;
  savedAt: string;
  project: unknown;
  /** Canonical media paths main had read-granted when it wrote the record. The project content itself is renderer-supplied. */
  grantedMedia: string[];
}

const fileOf = (dir: string, projectId: string): string => join(dir, `${projectId}.json`);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function asRecord(value: unknown): RawRecord | null {
  if (!isObject(value) || typeof value.savedAt !== 'string' || !('project' in value)) return null;
  const originalPath = value.originalPath;
  if (originalPath !== null && typeof originalPath !== 'string') return null;
  const media = Array.isArray(value.grantedMedia) ? value.grantedMedia.filter((m): m is string => typeof m === 'string') : [];
  return { originalPath, savedAt: value.savedAt, project: value.project, grantedMedia: media };
}

export interface WriteLimits {
  maxBytes?: number;
  maxRecords?: number;
}

/** N-01: eviction (a readdir) and the write that follows it must not interleave with another write into the same directory. */
const dirQueues = new Map<string, ReturnType<typeof createSerialQueue>>();
const queueFor = (dir: string): ReturnType<typeof createSerialQueue> => {
  const q = dirQueues.get(dir) ?? createSerialQueue();
  dirQueues.set(dir, q);
  return q;
};

/**
 * `grantedMedia` must come from main's path guard (never from the project): recovery grants reads only for these paths (H1).
 * S-02: a record over `maxBytes` is refused (VALIDATION_ERROR, nothing written), and a NEW project id at the record cap first
 * evicts the oldest record, so a long session cannot grow the directory between two startups.
 */
export async function writeAutosave(dir: string, project: ProjectV1, originalPath: string | null, grantedMedia: readonly string[] = [], limits: WriteLimits = {}): Promise<Result<{ savedAt: string }>> {
  if (!ID_PATTERN.test(project.id)) return fail('VALIDATION_ERROR', 'project id is not a uuid');
  const savedAt = new Date().toISOString();
  const body = JSON.stringify({ originalPath, savedAt, project, grantedMedia: grantedMedia.slice(0, MAX_GRANTED_MEDIA) });
  try {
    await mkdir(dir, { recursive: true });
    if (Buffer.byteLength(body) > (limits.maxBytes ?? MAX_RECORD_BYTES)) return fail('VALIDATION_ERROR', 'The project is too large to autosave', { reason: 'too-large' });
    await queueFor(dir)(async () => {
      await makeRoom(dir, project.id, limits.maxRecords ?? MAX_AUTOSAVE_RECORDS);
      await writeFileAtomic(fileOf(dir, project.id), body);
    });
    return ok({ savedAt });
  } catch (err) {
    return mapIoError(err);
  }
}

/** Keeps `maxRecords` including the one about to be written: a rewrite of an existing id evicts nothing. */
async function makeRoom(dir: string, projectId: string, maxRecords: number): Promise<void> {
  const names = await readdir(dir);
  if (names.includes(`${projectId}.json`)) return;
  await pruneRecords(dir, names, { now: Date.now(), maxAgeMs: AUTOSAVE_TTL_MS, maxCount: maxRecords - 1 });
}

async function readRecord(dir: string, projectId: string): Promise<RawRecord | null> {
  try {
    const parsed = parseJson(await readRegularFile(fileOf(dir, projectId), MAX_RECORD_BYTES));
    return parsed.ok ? asRecord(parsed.value) : null;
  } catch {
    return null;
  }
}

export interface ListOptions {
  now?: number;
  maxAgeMs?: number;
  maxCount?: number;
}

/** Deletes records past the TTL and those beyond the count cap (oldest first); returns the survivors' ids, newest first. */
async function pruneRecords(dir: string, names: string[], o: Required<ListOptions>): Promise<string[]> {
  const aged: { id: string; mtime: number }[] = [];
  for (const name of names) {
    const id = name.endsWith('.json') ? name.slice(0, -'.json'.length) : '';
    if (!ID_PATTERN.test(id)) continue; // foreign files are never touched
    try {
      aged.push({ id, mtime: (await stat(fileOf(dir, id))).mtimeMs });
    } catch {
      // vanished meanwhile
    }
  }
  aged.sort((a, b) => b.mtime - a.mtime);
  const keep = aged.filter((r, i) => i < o.maxCount && o.now - r.mtime <= o.maxAgeMs);
  for (const r of aged) if (!keep.includes(r)) await discardAutosave(dir, r.id).catch(() => undefined);
  return keep.map((r) => r.id);
}

/** Newest first. Prunes (TTL, count cap) first, so only the survivors are read. Junk (corrupt JSON, wrong inner id) is skipped. */
export async function listRecovery(dir: string, options: ListOptions = {}): Promise<RecoveryEntry[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const ids = await pruneRecords(dir, names, { now: options.now ?? Date.now(), maxAgeMs: options.maxAgeMs ?? AUTOSAVE_TTL_MS, maxCount: options.maxCount ?? MAX_AUTOSAVE_RECORDS });
  const entries: RecoveryEntry[] = [];
  for (const projectId of ids) {
    const record = await readRecord(dir, projectId);
    const innerId = isObject(record?.project) ? record.project.id : undefined;
    if (!record || innerId !== projectId) continue;
    entries.push({ projectId, originalPath: record.originalPath, autosavePath: fileOf(dir, projectId), savedAt: record.savedAt });
  }
  return entries.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export interface RecoveredAutosave {
  project: ProjectV1;
  originalPath: string | null;
  savedAt: string;
  missingAssetIds: string[];
  migratedFrom?: number;
}

export async function readAutosave(dir: string, projectId: string, options: { grant: (canonical: string) => string; registry?: MigrationRegistry }): Promise<Result<RecoveredAutosave>> {
  if (!ID_PATTERN.test(projectId)) return fail('VALIDATION_ERROR', 'project id is not a uuid');
  let bytes: Buffer;
  try {
    bytes = await readRegularFile(fileOf(dir, projectId), MAX_RECORD_BYTES);
  } catch (err) {
    return mapIoError(err);
  }
  const parsed = parseJson(bytes);
  const record = parsed.ok ? asRecord(parsed.value) : null;
  if (!record) return fail('PROJECT_PARSE_ERROR', 'The autosave record is damaged');
  const checked = checkProjectDocument(record.project, options.registry);
  if (!checked.ok) return checked;
  // H1: only media main itself had granted when it wrote the record can be granted again; every other asset path in the
  // project is renderer-supplied text and is reported missing (the grant callback returning a different string = refused).
  const trusted = new Set(record.grantedMedia);
  const resolved = resolveAssets(checked.data.project, record.originalPath, (c) => (trusted.has(c) ? options.grant(c) : ''));
  const data: RecoveredAutosave = { project: { ...checked.data.project, assets: resolved.assets }, originalPath: record.originalPath, savedAt: record.savedAt, missingAssetIds: resolved.missingAssetIds };
  if (checked.data.from !== checked.data.project.schemaVersion) data.migratedFrom = checked.data.from;
  return ok(data);
}

/** Idempotent. An id that is not a uuid is ignored (it could never have been written). */
export async function discardAutosave(dir: string, projectId: string): Promise<void> {
  if (!ID_PATTERN.test(projectId)) return;
  try {
    await unlink(fileOf(dir, projectId));
  } catch (err) {
    if (errnoCode(err) !== 'ENOENT') throw err;
  }
}
