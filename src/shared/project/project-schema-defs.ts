// JSON Schema (draft 2020-12) of the project file, mirrors project-types.ts / DATABASE_DESIGN.md.
// Every time field is `integer` (microseconds): a float such as 1.5 is rejected by design (ADR-003).
import { EXPORT_PRESETS } from '../export-presets';
import { PROJECT_ASPECTS } from './project-aspects';
import { CURRENT_SCHEMA_VERSION } from './project-types';

type Schema = Record<string, unknown>;

const uuid: Schema = { type: 'string', format: 'uuid' };
const nullableUuid: Schema = { type: ['string', 'null'], format: 'uuid' };
const timeUs: Schema = { type: 'integer', minimum: 0 };
const str: Schema = { type: 'string' };
const bool: Schema = { type: 'boolean' };
const rgba: Schema = { type: 'string', pattern: '^#[0-9A-Fa-f]{8}$' };
const nullableRgba: Schema = { type: ['string', 'null'], pattern: '^#[0-9A-Fa-f]{8}$' };
const gainDb: Schema = { type: 'number', minimum: -60, maximum: 12 };
const ref = (name: string): Schema => ({ $ref: `#/$defs/${name}` });
const enumOf = (...values: (string | number)[]): Schema => ({ enum: values });

function object(properties: Record<string, Schema>, optional: string[] = []): Schema {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
    additionalProperties: false,
  };
}
const arrayOf = (name: string): Schema => ({ type: 'array', items: ref(name) });

export const PROJECT_SCHEMA_ID = 'https://beto.vn/schemas/project-v1.json';

// One branch per aspect, built from the PROJECT_ASPECTS table: the pair aspect + size is pinned (a 4:3 project of 1920x1080 is invalid).
const settings: Schema = {
  oneOf: Object.entries(PROJECT_ASPECTS).map(([aspect, size]) =>
    object({ aspect: enumOf(aspect), width: enumOf(size.width), height: enumOf(size.height), fps: enumOf(30, 60), sampleRate: enumOf(48000) }),
  ),
};

const textStyle = object({
  fontId: str,
  sizeRel: { type: 'number', exclusiveMinimum: 0, maximum: 1 },
  color: rgba,
  background: nullableRgba,
  align: enumOf('left', 'center', 'right'),
  bold: bool,
  outlinePx: { type: 'number', minimum: 0 },
});

export const projectDefs: Record<string, Schema> = {
  ProjectSettings: settings,
  Fingerprint: object({ sizeBytes: timeUs, headTailSha256: { type: 'string', pattern: '^[0-9a-f]{64}$' }, durationUs: timeUs }),
  MediaProbe: object(
    {
      durationUs: timeUs,
      width: { type: 'integer', minimum: 1 },
      height: { type: 'integer', minimum: 1 },
      fpsNum: { type: 'integer', minimum: 1 },
      fpsDen: { type: 'integer', minimum: 1 },
      isVfr: bool,
      rotation: enumOf(0, 90, 180, 270),
      mirrored: bool,
      videoCodec: str,
      audioCodec: str,
      hasAudio: bool,
      sampleRate: { type: 'integer', minimum: 1 },
      channels: { type: 'integer', minimum: 1 },
    },
    ['width', 'height', 'fpsNum', 'fpsDen', 'mirrored', 'videoCodec', 'audioCodec', 'sampleRate', 'channels'],
  ),
  MediaAsset: object({
    id: uuid,
    kind: enumOf('video', 'audio', 'image'),
    originalPath: str,
    relativePath: { type: ['string', 'null'] },
    fingerprint: ref('Fingerprint'),
    probe: ref('MediaProbe'),
  }),
  TextStyle: textStyle,
  Track: object({
    id: uuid,
    kind: enumOf('video', 'audio', 'text', 'subtitle'),
    order: { type: 'integer' },
    name: str,
    muted: bool,
    locked: bool,
    hidden: bool,
    gainDb,
    subtitleStyle: { oneOf: [{ type: 'null' }, ref('TextStyle')] },
  }),
  Effect: object({
    id: uuid,
    kind: enumOf('colorAdjust'),
    brightness: { type: 'number', minimum: -1, maximum: 1 },
    contrast: { type: 'number', minimum: 0, maximum: 2 },
    saturation: { type: 'number', minimum: 0, maximum: 3 },
  }),
  Clip: object({
    id: uuid,
    trackId: uuid,
    assetId: uuid,
    timelineStartUs: timeUs,
    sourceInUs: timeUs,
    sourceOutUs: timeUs,
    gainDb,
    audioEnabled: bool,
    detachedFromClipId: nullableUuid,
    fadeInUs: timeUs,
    fadeOutUs: timeUs,
    effects: arrayOf('Effect'),
  }),
  Transition: object({
    id: uuid,
    trackId: uuid,
    kind: enumOf('crossfade', 'fadeFromBlack', 'fadeToBlack'),
    fromClipId: nullableUuid,
    toClipId: nullableUuid,
    durationUs: { type: 'integer', minimum: 1 },
  }),
  TextOverlay: object({
    id: uuid,
    trackId: uuid,
    timelineStartUs: timeUs,
    durationUs: timeUs,
    text: str,
    style: ref('TextStyle'),
    position: object({
      x: { type: 'number', minimum: 0, maximum: 1 },
      y: { type: 'number', minimum: 0, maximum: 1 },
      anchor: enumOf('center', 'topLeft'),
    }),
  }),
  SubtitleCue: object({ id: uuid, trackId: uuid, startUs: timeUs, endUs: timeUs, text: str }),
  LastExport: object({ presetId: enumOf(...Object.keys(EXPORT_PRESETS)), quality: enumOf(0, 1, 2), burnSubtitles: bool }),
};

export const projectSchema: Schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: PROJECT_SCHEMA_ID,
  ...object({
    schemaVersion: { const: CURRENT_SCHEMA_VERSION },
    id: uuid,
    name: str,
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
    settings: ref('ProjectSettings'),
    assets: arrayOf('MediaAsset'),
    tracks: arrayOf('Track'),
    clips: arrayOf('Clip'),
    textOverlays: arrayOf('TextOverlay'),
    subtitleCues: arrayOf('SubtitleCue'),
    transitions: arrayOf('Transition'),
    lastExport: { oneOf: [{ type: 'null' }, ref('LastExport')] },
  }),
  $defs: projectDefs,
};
