// beto-cli `capabilities` (FR-001 AC 4): what this build accepts, as one JSON-able object. Nothing is copied: presets, enums,
// fonts and limits are read from the modules the app itself uses, so a schema or preset change shows up here without an edit.
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ExportPreset } from '@shared/export-presets';
import { MAX_AUDIO_INPUTS, MAX_VIDEO_INPUTS_PER_SEGMENT } from '@shared/export-compiler/export-limits';
import { projectDefs } from '@shared/project/project-schema-defs';
import { CURRENT_SCHEMA_VERSION, MAX_TIMELINE_US } from '@shared/project/project-types';
import type { ExportQuality } from '@shared/project/project-types';
import { FONT_CATALOG } from '@shared/text-overlay/font-catalog';
import type { Result } from '@shared/ipc-contract';
import type { AppInfo } from '../app/app-info-service';
import { MAX_RASTER_BYTES, MAX_RASTER_TOTAL_BYTES } from '../export/export-raster-check';
import { MAX_PROJECT_BYTES } from '../project/project-file-service';
import { CLI_EXIT } from './cli-output';
import type { CliResult } from './cli-output';

export interface CliCapabilities {
  appVersion: string;
  schemaVersion: number;
  ffmpegVersion: string;
  presets: ExportPreset[];
  qualities: ExportQuality[];
  aspects: string[];
  assetKinds: string[];
  trackKinds: string[];
  transitionKinds: string[];
  effectKinds: string[];
  fonts: { id: string; family: string }[];
  limits: Record<'MAX_VIDEO_INPUTS_PER_SEGMENT' | 'MAX_AUDIO_INPUTS' | 'MAX_TIMELINE_US' | 'MAX_PROJECT_BYTES' | 'MAX_RASTER_BYTES' | 'MAX_RASTER_TOTAL_BYTES', number>;
}

type SchemaNode = Record<string, unknown>;
const isNode = (v: unknown): v is SchemaNode => typeof v === 'object' && v !== null;

/** The `enum` of `properties.<field>` in a schema node, or []. */
function enumOfField(node: unknown, field: string): string[] {
  const props = isNode(node) ? node.properties : undefined;
  const values = isNode(props) && isNode(props[field]) ? props[field].enum : undefined;
  return Array.isArray(values) ? values.map(String) : [];
}

/** `ProjectSettings` is a `oneOf` with one branch per aspect (size is tied to the aspect). */
export function settingsAspects(): string[] {
  const branches = projectDefs.ProjectSettings?.oneOf;
  const all = Array.isArray(branches) ? branches.flatMap((b) => enumOfField(b, 'aspect')) : [];
  return [...new Set(all)];
}

export function buildCapabilities(facts: { appVersion: string; ffmpegVersion: string }): CliCapabilities {
  return {
    appVersion: facts.appVersion,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ffmpegVersion: facts.ffmpegVersion,
    presets: Object.values(EXPORT_PRESETS).map((p) => ({ id: p.id, width: p.width, height: p.height, aspect: p.aspect })),
    qualities: [0, 1, 2],
    aspects: settingsAspects(),
    assetKinds: enumOfField(projectDefs.MediaAsset, 'kind'),
    trackKinds: enumOfField(projectDefs.Track, 'kind'),
    transitionKinds: enumOfField(projectDefs.Transition, 'kind'),
    effectKinds: enumOfField(projectDefs.Effect, 'kind'),
    fonts: FONT_CATALOG.map((f) => ({ id: f.id, family: f.family })),
    limits: { MAX_VIDEO_INPUTS_PER_SEGMENT, MAX_AUDIO_INPUTS, MAX_TIMELINE_US, MAX_PROJECT_BYTES, MAX_RASTER_BYTES, MAX_RASTER_TOTAL_BYTES },
  };
}

/** `getInfo` is the app:getInfo service (it runs the vendored `ffmpeg -version`); exit 1 + its error code when ffmpeg is missing. */
export async function runCliCapabilities(appVersion: string, getInfo: () => Promise<Result<AppInfo>>): Promise<CliResult> {
  const info = await getInfo();
  if (!info.ok) return { exit: CLI_EXIT.FAILED, err: { code: info.error.code, message: info.error.message } };
  return { exit: CLI_EXIT.OK, out: buildCapabilities({ appVersion, ffmpegVersion: info.data.ffmpegVersion }) };
}
