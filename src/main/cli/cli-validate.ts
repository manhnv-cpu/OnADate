// beto-cli `validate` (FR-001 AC 2). The app's open check (project-file-service.ts checkProjectDocument) stops at the first failing layer and
// flattens the errors to strings. The CLI runs the same three layers itself so every problem comes back as {code, entityId, path, message}:
//   migrate in memory -> JSON schema (all errors) -> project constraints (only when the shape is valid, like the app).
// A test asserts both agree on ok / not ok. No message carries file content (the JSON parser message quotes it, so it is dropped).
import { lstat } from 'node:fs/promises';
import { projectAjv, PROJECT_SCHEMA_ID } from '@shared/project/project-schema';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { ProjectV1 } from '@shared/project/project-types';
import { migrateToCurrent } from '@shared/project-migrations';
import { canonicalPath } from '../security/path-guard';
import { errnoCode, mapIoError } from '../project/io-errors';
import { MAX_PROJECT_BYTES, parseJson, readRegularFile } from '../project/project-file-service';
import type { CliCommand } from './cli-args';
import { CLI_EXIT } from './cli-output';
import type { CliResult } from './cli-output';
import { constraintFieldPath } from './constraint-field-paths';

export interface CliError {
  code: string;
  entityId: string | null;
  path: string;
  message: string;
}
export interface CliValidation {
  ok: boolean;
  errors: CliError[];
  project?: ProjectV1;
  /** Schema version the file had before the in-memory migration; absent when the file is already current. */
  migratedFrom?: number;
  /** The file could not be read at all (missing, no permission, too large to open): the command reports a usage error, not a verdict. */
  unreadable?: true;
  /** The path exists but is not a regular file (a pipe, a device): refused before any open, a pipe with no writer would block for ever. The error code is VALIDATION_ERROR. */
  notRegularFile?: true;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const escapePointer = (s: string): string => s.replaceAll('~', '~0').replaceAll('/', '~1');
const unescapePointer = (s: string): string => s.replaceAll('~1', '/').replaceAll('~0', '~');
const failure = (code: string, path: string, message: string): CliValidation => ({ ok: false, errors: [{ code, entityId: null, path, message }] });

/** `id` of the deepest array item the pointer walks through (a clip for `/clips/0/gainDb`), else null. */
function entityIdAt(doc: unknown, pointer: string): string | null {
  let node: unknown = doc;
  let found: string | null = null;
  for (const raw of pointer.split('/').slice(1)) {
    const parent: unknown = node;
    node = Array.isArray(parent) ? parent[Number(raw)] : isRecord(parent) ? parent[unescapePointer(raw)] : undefined;
    if (Array.isArray(parent) && isRecord(node) && typeof node.id === 'string') found = node.id;
  }
  return found;
}

function schemaErrors(doc: unknown): CliError[] | null {
  const validate = projectAjv.getSchema(PROJECT_SCHEMA_ID);
  if (!validate) throw new Error('project schema failed to compile');
  if (validate(doc)) return null;
  const seen = new Set<string>();
  const out: CliError[] = [];
  for (const e of validate.errors ?? []) {
    const params = e.params as { missingProperty?: string; additionalProperty?: string };
    const leaf = params.missingProperty ?? params.additionalProperty; // required / additionalProperties name the field in params
    const path = (leaf === undefined ? e.instancePath : `${e.instancePath}/${escapePointer(leaf)}`) || '/';
    const message = e.message ?? 'invalid';
    if (seen.has(`${path}\u0000${message}`)) continue;
    seen.add(`${path}\u0000${message}`);
    out.push({ code: 'SCHEMA_INVALID', entityId: entityIdAt(doc, e.instancePath), path, message });
  }
  return out;
}

export function validateProjectDocument(doc: unknown): CliValidation {
  const migrated = migrateToCurrent(doc);
  if (!migrated.ok) {
    const { code, message } = migrated.error;
    if (code === 'PROJECT_SCHEMA_UNSUPPORTED') return failure(code, '/schemaVersion', message);
    if (code === 'PROJECT_MIGRATION_FAILED') return failure(code, '/', message);
    return failure('SCHEMA_INVALID', isRecord(doc) ? '/schemaVersion' : '/', message); // not an object / no valid schemaVersion
  }
  const shape = schemaErrors(migrated.data.doc);
  if (shape) return { ok: false, errors: shape };
  const project = migrated.data.doc as ProjectV1; // the schema just accepted it
  const violations = checkProjectConstraints(project);
  if (violations.length > 0) {
    return { ok: false, errors: violations.map((v) => ({ code: v.code, entityId: v.entityId, path: constraintFieldPath(v, project), message: v.message })) };
  }
  return migrated.data.from === CURRENT_SCHEMA_VERSION ? { ok: true, errors: [], project } : { ok: true, errors: [], project, migratedFrom: migrated.data.from };
}

export function validateProjectBytes(bytes: Buffer): CliValidation {
  const parsed = parseJson(bytes);
  return parsed.ok ? validateProjectDocument(parsed.value) : failure('PROJECT_PARSE_ERROR', '/', 'The project file is not valid JSON');
}

/** True for a path that exists and is not a regular file. A missing or unreadable path is left to the read, which reports it with its own error. */
async function isSpecialFile(path: string): Promise<boolean> {
  try {
    return !(await lstat(path)).isFile();
  } catch {
    return false;
  }
}

/** The one place validate, import and render read a project file from: refuses a pipe or device before open(2) can block on it. */
export async function readProjectForCli(path: string): Promise<CliValidation> {
  const canonical = canonicalPath(path); // resolves symlinks; the read itself still refuses a final symlink (O_NOFOLLOW)
  if (canonical === null) return { ...failure('PROJECT_FILE_NOT_FOUND', '/', 'The project file path is not usable'), unreadable: true };
  if (await isSpecialFile(canonical)) return { ...failure('VALIDATION_ERROR', '/', 'The project path is not a regular file'), notRegularFile: true };
  let bytes: Buffer;
  try {
    bytes = await readRegularFile(canonical, MAX_PROJECT_BYTES);
  } catch (err) {
    const errno = errnoCode(err);
    if (errno === 'EFBIG') return failure('PROJECT_PARSE_ERROR', '/', 'The project file is too large');
    const mapped = mapIoError(err);
    const code = errno === 'ENOENT' || errno === 'ENOTDIR' ? 'PROJECT_FILE_NOT_FOUND' : mapped.ok ? 'INTERNAL' : mapped.error.code;
    return { ...failure(code, '/', 'The project file cannot be read'), unreadable: true };
  }
  return validateProjectBytes(bytes);
}

/** Exit 0 = valid (`migratedFrom` in the output when the file is an older schema, which `import` will back up and rewrite); 1 = the file was read and has errors (stdout lists them); 2 = the file could not be read at all (stderr error line only). */
export async function runCliValidate(cmd: Extract<CliCommand, { name: 'validate' }>): Promise<CliResult> {
  const r = await readProjectForCli(cmd.project);
  if (r.unreadable) {
    const first = r.errors[0];
    return { exit: CLI_EXIT.USAGE, err: { code: first?.code ?? 'PROJECT_FILE_NOT_FOUND', message: first?.message ?? 'The project file cannot be read' } };
  }
  const out = r.migratedFrom === undefined ? { ok: r.ok, errors: r.errors } : { ok: r.ok, errors: r.errors, migratedFrom: r.migratedFrom };
  return { exit: r.ok ? CLI_EXIT.OK : CLI_EXIT.FAILED, out };
}
