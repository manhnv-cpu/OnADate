// Project file model, 1:1 with database/DATABASE_DESIGN.md (ADR-003). Time = integer microseconds (`*Us`).
// Keep project-schema-defs.ts in step with every change here (test_projectSchema_* guard the pairing).
import type { Fps } from '../time';
import type { ProjectAspect } from './project-aspects';

export const CURRENT_SCHEMA_VERSION = 3 as const; // v3 (T-111): MediaAsset kind 'image' + optional probe.mirrored; v2 (T-110): aspects 4:3, 1:1, 4:5. Both identity migrations
export const MAX_TIMELINE_US = 60 * 60 * 1_000_000; // BR-005: 60 minutes

export type Uuid = string;
export type IsoDateTime = string;
export type ExportPresetId = '1080p' | '720p' | 'vertical1080' | '1080p-4x3' | '720p-4x3' | '1080p-1x1' | '1080p-4x5';
export type ExportQuality = 0 | 1 | 2;
export type TrackKind = 'video' | 'audio' | 'text' | 'subtitle';

export interface ProjectSettings {
  aspect: ProjectAspect;
  width: number; // = PROJECT_ASPECTS[aspect].width (the schema pins the pair)
  height: number;
  fps: Fps;
  sampleRate: 48000;
}

export interface Fingerprint {
  sizeBytes: number;
  headTailSha256: string;
  durationUs: number;
}

export interface MediaProbe {
  durationUs: number;
  width?: number;
  height?: number;
  fpsNum?: number;
  fpsDen?: number;
  isVfr: boolean;
  rotation: 0 | 90 | 180 | 270;
  /** Image only (T-111): the EXIF orientation also mirrors the picture (values 2, 4, 5, 7). Absent = not mirrored. */
  mirrored?: boolean;
  videoCodec?: string;
  audioCodec?: string;
  hasAudio: boolean;
  sampleRate?: number;
  channels?: number;
}

export interface MediaAsset {
  id: Uuid;
  /** 'image' (T-111): a still picture, probe.durationUs = MAX_TIMELINE_US (src/shared/project/asset-kinds.ts). */
  kind: 'video' | 'audio' | 'image';
  originalPath: string;
  relativePath: string | null;
  fingerprint: Fingerprint;
  probe: MediaProbe;
}

export interface TextStyle {
  fontId: string;
  sizeRel: number;
  color: string; // #RRGGBBAA
  background: string | null; // #RRGGBBAA
  align: 'left' | 'center' | 'right';
  bold: boolean;
  /** Outline width in px at a 1080-high frame; drawn as outlinePx x frameHeight / 1080 (`outlineWidthPx` in renderer/text-rasterizer/text-layout.ts). */
  outlinePx: number;
}

export interface Track {
  id: Uuid;
  kind: TrackKind;
  order: number;
  name: string;
  muted: boolean;
  locked: boolean;
  hidden: boolean;
  gainDb: number;
  subtitleStyle: TextStyle | null;
}

export interface ColorAdjustEffect {
  id: Uuid;
  kind: 'colorAdjust';
  brightness: number; // -1..1
  contrast: number; // 0..2
  saturation: number; // 0..3
}
export type Effect = ColorAdjustEffect;

export interface Clip {
  id: Uuid;
  trackId: Uuid;
  assetId: Uuid;
  timelineStartUs: number;
  sourceInUs: number;
  sourceOutUs: number;
  gainDb: number;
  audioEnabled: boolean;
  detachedFromClipId: Uuid | null;
  fadeInUs: number;
  fadeOutUs: number;
  effects: Effect[];
}

export type TransitionKind = 'crossfade' | 'fadeFromBlack' | 'fadeToBlack';
export interface Transition {
  id: Uuid;
  trackId: Uuid;
  kind: TransitionKind;
  fromClipId: Uuid | null;
  toClipId: Uuid | null;
  durationUs: number;
}

export interface TextOverlay {
  id: Uuid;
  trackId: Uuid;
  timelineStartUs: number;
  durationUs: number;
  text: string;
  style: TextStyle;
  position: { x: number; y: number; anchor: 'center' | 'topLeft' };
}

export interface SubtitleCue {
  id: Uuid;
  trackId: Uuid;
  startUs: number;
  endUs: number;
  text: string;
}

export interface LastExport {
  presetId: ExportPresetId;
  quality: ExportQuality;
  burnSubtitles: boolean;
}

export interface ProjectV1 {
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  id: Uuid;
  name: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  settings: ProjectSettings;
  assets: MediaAsset[];
  tracks: Track[];
  clips: Clip[];
  textOverlays: TextOverlay[];
  subtitleCues: SubtitleCue[];
  transitions: Transition[];
  lastExport: LastExport | null;
}

// --- local app data (database/DATABASE_DESIGN.md "Dữ liệu cục bộ") ---
export interface AppSettings {
  schemaVersion: 1;
  locale: 'vi' | 'en';
  cacheLimitBytes: number;
  autosaveIntervalSec: number; // <= 30 (FR-002)
  defaultQuality: ExportQuality;
}

export interface RecentProject {
  path: string;
  name: string;
  lastOpenedAt: IsoDateTime;
  exists?: boolean; // filled by recent:list
}

export interface AutosaveRecord {
  originalPath: string | null;
  savedAt: IsoDateTime;
  project: ProjectV1;
}
