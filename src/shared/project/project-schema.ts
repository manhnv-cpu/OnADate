import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { PROJECT_SCHEMA_ID, projectSchema } from './project-schema-defs';
import type { ProjectV1 } from './project-types';

export { PROJECT_SCHEMA_ID };
export type ValidationResult = { ok: true; project: ProjectV1 } | { ok: false; errors: string[] };

/** Ajv instance shared with ipc-schemas.ts so IPC payloads can `$ref` project definitions. */
export function createAjv(): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  ajv.addSchema(projectSchema);
  return ajv;
}

export const projectAjv = createAjv();
const compiled = projectAjv.getSchema<ProjectV1>(PROJECT_SCHEMA_ID);
if (!compiled) throw new Error('project schema failed to compile');
const validate: ValidateFunction<ProjectV1> = compiled;

export function formatAjvErrors(errors: { instancePath: string; message?: string }[] | null | undefined): string[] {
  return (errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
}

export function validateProjectV1(doc: unknown): ValidationResult {
  if (validate(doc)) return { ok: true, project: doc };
  return { ok: false, errors: formatAjvErrors(validate.errors) };
}

/** Reference to a definition of the project schema, for IPC request schemas. */
export function projectDefRef(name: string): { $ref: string } {
  return { $ref: `${PROJECT_SCHEMA_ID}#/$defs/${name}` };
}
