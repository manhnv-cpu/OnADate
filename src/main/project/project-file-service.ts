// Open / save of `.beto.json` project files. Receives canonical, already-authorised paths (the IPC layer resolves them
// with the path guard); this layer still opens with O_NOFOLLOW and requires a regular file.
// Open: read (size cap) -> JSON -> migrate in memory -> JSON schema -> project constraints -> asset lookup. Never writes.
// Save: validate -> read what is on disk (refuse to overwrite a NEWER schema, AC-003; copy an OLDER one to
// `<name>.v<N>.bak.json` once) -> atomic write.
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { migrateToCurrent } from '@shared/project-migrations';
import type { MigrationRegistry } from '@shared/project-migrations';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import { validateProjectV1 } from '@shared/project/project-schema';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { ProjectV1 } from '@shared/project/project-types';
import { resolveAssets } from './asset-resolver';
import { writeFileAtomic } from './atomic-write';
import { errnoCode, mapIoError } from './io-errors';

export const MAX_PROJECT_BYTES = 64 * 1024 * 1024;
const MAX_REPORTED_ERRORS = 20;

export interface OpenOptions {
  /** Called with the canonical path of each asset file found; returns the string to remember (path guard allowRead). */
  grant: (canonical: string) => string;
  registry?: MigrationRegistry;
  maxBytes?: number;
}
export interface OpenedFile {
  project: ProjectV1;
  migratedFrom?: number;
  missingAssetIds: string[];
}

/** Reads one regular file without following a final symlink. Throws an errno-coded error (ELOOP, EISDIR, EFBIG, ...). */
export async function readRegularFile(path: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw Object.assign(new Error('not a regular file'), { code: 'EISDIR' });
    if (stat.size > maxBytes) throw Object.assign(new Error('file too large'), { code: 'EFBIG' });
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

export function parseJson(bytes: Buffer): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(bytes.toString('utf8')) };
  } catch {
    return { ok: false }; // the parser message quotes file content; never forward it
  }
}

export async function openProjectFile(path: string, options: OpenOptions): Promise<Result<OpenedFile>> {
  let bytes: Buffer;
  try {
    bytes = await readRegularFile(path, options.maxBytes ?? MAX_PROJECT_BYTES);
  } catch (err) {
    if (errnoCode(err) === 'EFBIG') return fail('PROJECT_PARSE_ERROR', 'The project file is too large');
    return mapIoError(err);
  }
  const parsed = parseJson(bytes);
  if (!parsed.ok) return fail('PROJECT_PARSE_ERROR', 'The project file is not valid JSON');
  const checked = checkProjectDocument(parsed.value, options.registry);
  if (!checked.ok) return checked;
  const resolved = resolveAssets(checked.data.project, path, options.grant);
  const data: OpenedFile = { project: { ...checked.data.project, assets: resolved.assets }, missingAssetIds: resolved.missingAssetIds };
  if (checked.data.from !== CURRENT_SCHEMA_VERSION) data.migratedFrom = checked.data.from;
  return ok(data);
}

/** Migrate in memory, then JSON schema, then project constraints. Shared by open and autosave recovery. */
export function checkProjectDocument(doc: unknown, registry?: MigrationRegistry): Result<{ project: ProjectV1; from: number }> {
  const migrated = migrateToCurrent(doc, registry);
  if (!migrated.ok) return migrated;
  const validation = validateProjectV1(migrated.data.doc);
  if (!validation.ok) return fail('PROJECT_SCHEMA_INVALID', 'The project file does not match the project format', { errors: validation.errors.slice(0, MAX_REPORTED_ERRORS) });
  const violations = checkProjectConstraints(validation.project);
  if (violations.length > 0) return fail('PROJECT_SCHEMA_INVALID', 'The project file breaks a project rule', { violations: violations.slice(0, MAX_REPORTED_ERRORS) });
  return ok({ project: validation.project, from: migrated.data.from });
}

/** `<stem>.v<N>.bak.json` next to the project; stem = file name without `.beto.json` (or `.json`). */
export function backupPath(path: string, version: number): string {
  const name = basename(path).replace(/\.beto\.json$/i, '').replace(/\.json$/i, '');
  return join(dirname(path), `${name}.v${version}.bak.json`);
}

type OnDisk = { kind: 'none' } | { kind: 'other' } | { kind: 'project'; version: number; bytes: Buffer };

async function inspectExisting(path: string): Promise<OnDisk> {
  let bytes: Buffer;
  try {
    bytes = await readRegularFile(path, MAX_PROJECT_BYTES);
  } catch (err) {
    const code = errnoCode(err);
    if (code === 'ENOENT') return { kind: 'none' };
    if (code === 'EFBIG') return { kind: 'other' }; // not a project of ours; the user confirmed replacing it in the save panel
    throw err;
  }
  const parsed = parseJson(bytes);
  const version = parsed.ok && typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { schemaVersion?: unknown }).schemaVersion : undefined;
  return typeof version === 'number' && Number.isInteger(version) && version >= 0 ? { kind: 'project', version, bytes } : { kind: 'other' };
}

export async function saveProjectFile(path: string, project: ProjectV1): Promise<Result<{ savedAt: string }>> {
  const validation = validateProjectV1(project);
  if (!validation.ok) return fail('PROJECT_SCHEMA_INVALID', 'The project does not match the project format', { errors: validation.errors.slice(0, MAX_REPORTED_ERRORS) });
  const violations = checkProjectConstraints(project);
  if (violations.length > 0) return fail('PROJECT_SCHEMA_INVALID', 'The project breaks a project rule', { violations: violations.slice(0, MAX_REPORTED_ERRORS) });
  try {
    const existing = await inspectExisting(path);
    if (existing.kind === 'project' && existing.version > CURRENT_SCHEMA_VERSION) {
      return fail('PROJECT_SCHEMA_UNSUPPORTED', 'The file was saved by a newer version of BETO and will not be overwritten', { fileVersion: existing.version, appVersion: CURRENT_SCHEMA_VERSION });
    }
    if (existing.kind === 'project' && existing.version < CURRENT_SCHEMA_VERSION) {
      await writeFileAtomic(backupPath(path, existing.version), existing.bytes, { exclusive: true }).catch((err: unknown) => {
        if (errnoCode(err) !== 'EEXIST') throw err; // the first backup already holds the original; keep it
      });
    }
    await writeFileAtomic(path, `${JSON.stringify(project, null, 2)}\n`);
    return ok({ savedAt: new Date().toISOString() });
  } catch (err) {
    return mapIoError(err);
  }
}
