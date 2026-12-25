// Project file migrations (database/MIGRATION_PLAN.md). Runs in memory only: the file on disk is written by a user save,
// after the original has been copied to `<name>.v<N>.bak.json` (project-file-service.ts).
// MIGRATIONS[n] turns a version-n document into version n+1. 1 -> 2 (T-110) is an identity step: v2 only adds aspects and
// export preset ids, so every v1 document is already a valid v2 document once the runner sets schemaVersion. 2 -> 3 (T-111) is
// identity too: v3 only adds the asset kind 'image' and the optional MediaProbe.mirrored, which no v2 document contains.
// The registry parameter of the runner lets tests inject longer chains.
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import { CURRENT_SCHEMA_VERSION } from '../project/project-types';

export type MigrationStep = (doc: Record<string, unknown>) => Record<string, unknown>;
export type MigrationRegistry = Record<number, MigrationStep>;

export const MIGRATIONS: MigrationRegistry = { 1: (doc) => doc, 2: (doc) => doc };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `current` is a parameter for tests only; production callers use the default. The input document is never mutated. */
export function migrateToCurrent(
  input: unknown,
  registry: MigrationRegistry = MIGRATIONS,
  current: number = CURRENT_SCHEMA_VERSION,
): Result<{ doc: unknown; from: number }> {
  if (!isRecord(input)) return fail('PROJECT_SCHEMA_INVALID', 'The project file is not a project document');
  const from = input.schemaVersion;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 0) return fail('PROJECT_SCHEMA_INVALID', 'The project file has no valid schemaVersion');
  if (from > current) {
    return fail('PROJECT_SCHEMA_UNSUPPORTED', 'This project was saved by a newer version of BETO', { fileVersion: from, appVersion: current });
  }
  let doc: Record<string, unknown> = structuredClone(input);
  for (let version = from; version < current; version++) {
    const step = registry[version];
    if (!step) return fail('PROJECT_MIGRATION_FAILED', `No migration from schema version ${version}`, { fromVersion: version });
    try {
      const next: unknown = step(doc);
      if (!isRecord(next)) return fail('PROJECT_MIGRATION_FAILED', `Migration from version ${version} returned no document`, { fromVersion: version });
      doc = { ...next, schemaVersion: version + 1 };
    } catch (err) {
      return fail('PROJECT_MIGRATION_FAILED', `Migration from version ${version} failed`, { fromVersion: version, cause: err instanceof Error ? err.message : String(err) });
    }
  }
  return ok({ doc, from });
}
