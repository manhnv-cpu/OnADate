// Request schemas for every IPC channel: main validates each payload before running a handler (API_CONTRACT "Conventions").
// Responses are produced by trusted main code and are not re-validated.
import type { ValidateFunction } from 'ajv/dist/2020.js';
import { EXPORT_PRESETS } from './export-presets';
import type { ChannelName } from './ipc-contract';
import { PROJECT_SCHEMA_ID, formatAjvErrors, projectAjv, projectDefRef } from './project/project-schema';

type Schema = Record<string, unknown>;

// `instanceof` keyword so binary fields (ExportRequest.rasters[].png) can be checked: { instanceof: 'Uint8Array' }.
const constructors: Record<string, (v: unknown) => boolean> = { Uint8Array: (v) => v instanceof Uint8Array };
projectAjv.addKeyword({
  keyword: 'instanceof',
  schemaType: 'string',
  validate: (name: string, data: unknown) => constructors[name]?.(data) === true,
});

const absPath: Schema = { type: 'string', minLength: 1, maxLength: 4096, pattern: '^/[^\\u0000]*$' };
const uuid: Schema = { type: 'string', format: 'uuid' };
const fps: Schema = { enum: [30, 60] };
const fileName: Schema = { type: 'string', minLength: 1, maxLength: 255, pattern: '^[^/\\u0000]+$' };
const empty: Schema = { type: 'object', additionalProperties: false };
const array = (items: Schema, extra: Schema = {}): Schema => ({ type: 'array', items, ...extra });

function obj(properties: Record<string, Schema>, optional: string[] = []): Schema {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
    additionalProperties: false,
  };
}

const project = { $ref: PROJECT_SCHEMA_ID };
// The project schema's MediaAsset (also used when a .beto file is opened) takes any string as `originalPath`. Only `media:stillFrame` (the
// busiest channel: every pause and capture hands the path to the path guard, which stats it component by component on the main thread)
// uses the strict asset: absolute and as short as every other path field here (audit S-03, owner decision B). Tightened HERE so saved
// projects still open. The relink and derived channels keep the plain MediaAsset: relink repairs a bad stored path and ensureDerived
// skips an unusable path per asset instead of failing the batch.
const asset = projectDefRef('MediaAsset');
const stillAsset: Schema = { allOf: [asset, { type: 'object', properties: { originalPath: absPath } }] };
const assets = array(asset, { maxItems: 5000 });

export const ipcRequestSchemas: Record<ChannelName, Schema> = {
  'app:getInfo': empty,
  'dialog:openMedia': obj({ multi: { const: true } }),
  'dialog:openProject': empty,
  'dialog:openSubtitle': empty,
  'dialog:saveProject': obj({ suggestedName: fileName }),
  'dialog:saveExport': obj({ suggestedName: fileName, ext: { enum: ['mp4', 'srt'] } }),
  'dialog:pickFolder': empty,
  'dialog:registerDropped': obj({ paths: array(absPath, { maxItems: 1000 }) }),
  'settings:get': empty,
  'settings:set': obj(
    {
      schemaVersion: { const: 1 },
      locale: { enum: ['vi', 'en'] },
      cacheLimitBytes: { type: 'integer', minimum: 0 },
      autosaveIntervalSec: { type: 'integer', minimum: 1, maximum: 30 },
      defaultQuality: { enum: [0, 1, 2] },
    },
    ['schemaVersion', 'locale', 'cacheLimitBytes', 'autosaveIntervalSec', 'defaultQuality'],
  ),
  'recent:list': empty,
  'recent:remove': obj({ path: absPath }),
  'project:open': obj({ path: absPath }),
  'project:save': obj({ path: absPath, project }),
  'project:autosave': obj({ project, originalPath: { oneOf: [absPath, { type: 'null' }] } }),
  'project:listRecovery': empty,
  'project:recover': obj({ projectId: uuid }),
  'project:discardRecovery': obj({ projectId: uuid }),
  'media:import': obj({ paths: array(absPath, { minItems: 1, maxItems: 500 }), projectFps: fps, projectPath: absPath }, ['projectPath']),
  'media:ensureDerived': obj({ assets, projectFps: fps }),
  'media:getDerived': obj({ assetId: uuid, fingerprintKey: { type: 'string', pattern: '^[0-9a-f]{64}$' } }),
  'media:stillFrame': obj({ asset: stillAsset, sourceUs: { type: 'integer', minimum: 0, maximum: 4e12 }, fps, width: { type: 'integer', minimum: 2, maximum: 4096 }, height: { type: 'integer', minimum: 2, maximum: 4096 } }),
  'media:relinkCheck': obj({ asset, candidatePath: absPath }),
  'media:relinkSearch': obj({ folder: absPath, assets }),
  'subtitle:importSrt': obj({ path: absPath }),
  'subtitle:exportSrt': obj({ path: absPath, cues: array(projectDefRef('SubtitleCue'), { maxItems: 20000 }) }),
  'export:start': obj({
    project,
    presetId: { enum: Object.keys(EXPORT_PRESETS) },
    quality: { enum: [0, 1, 2] },
    burnSubtitles: { type: 'boolean' },
    outputPath: absPath,
    overwrite: { type: 'boolean' },
    rasters: array(
      obj({ refId: uuid, png: { instanceof: 'Uint8Array' }, width: { type: 'integer', minimum: 1 }, height: { type: 'integer', minimum: 1 } }),
      { maxItems: 20000 },
    ),
  }),
  'job:cancel': obj({ jobId: uuid }),
  'job:list': empty,
  'cache:getUsage': empty,
  'cache:clear': obj({ scope: { enum: ['proxies', 'all'] } }),
  'update:check': empty,
  'update:install': empty,
};

const validators = new Map<ChannelName, ValidateFunction>();
function validatorFor(channel: ChannelName): ValidateFunction {
  let v = validators.get(channel);
  if (!v) {
    v = projectAjv.compile(ipcRequestSchemas[channel]);
    validators.set(channel, v);
  }
  return v;
}

export type RequestValidation = { ok: true } | { ok: false; errors: string[] };

export function validateRequest(channel: ChannelName, req: unknown): RequestValidation {
  const validate = validatorFor(channel);
  return validate(req) ? { ok: true } : { ok: false, errors: formatAjvErrors(validate.errors) };
}
