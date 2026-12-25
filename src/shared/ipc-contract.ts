// IPC contract v6 (FROZEN). Source of truth: docs/API_CONTRACT.md.
// Changing anything here after the freeze = bump IPC_CONTRACT_VERSION + a Changelog row in the doc.
// Runtime-free on purpose (no ajv import): the sandboxed preload bundles this file.
import type { AppError, ErrorCode } from './ipc-error-codes';
import type { AppSettings, ExportPresetId, ExportQuality, Fingerprint, MediaAsset, ProjectV1, RecentProject, SubtitleCue } from './project/project-types';
import type { Fps } from './time';

export { ERROR_CODES } from './ipc-error-codes';
export type { AppError, ErrorCode };
export const IPC_CONTRACT_VERSION = 6; // v6 (T-111): MediaAsset kind 'image', MediaProbe.mirrored, project schemaVersion 3; v5 (T-110): 4:3/1:1/4:5 presets

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };
export type JobId = string; // uuid
export type JobKind = 'probe' | 'proxy' | 'thumbnails' | 'waveform' | 'export';
export type Empty = Record<string, never>;
type PathResult = { path: string | null };
/** `paths` = granted (canonical, use these later); `skipped` = what the user picked/dropped that main rejected, as given, never a granted path. */
export type PickedPaths = { paths: string[]; skipped: string[] };
type JobRef = { assetId: string; jobId: JobId; kind: JobKind };
type DerivedPaths = { proxyPath?: string; thumbsSpritePath?: string; thumbIntervalUs?: number; waveformPath?: string; samplesPerPeak?: number };
type RecoveryItem = { projectId: string; originalPath: string | null; autosavePath: string; savedAt: string };
type OpenedProject = { project: ProjectV1; missingAssetIds: string[] };

export interface ExportRequest {
  project: ProjectV1;
  presetId: ExportPresetId; // must match the project aspect (vertical1080 = 9:16, *-4x3 = 4:3, *-1x1 = 1:1, *-4x5 = 4:5)
  quality: ExportQuality;
  burnSubtitles: boolean;
  outputPath: string; // written as .part.mp4 then renamed
  overwrite: boolean;
  rasters: { refId: string; png: Uint8Array; width: number; height: number }[]; // refId = TextOverlay.id | SubtitleCue.id
}

export interface IpcChannels {
  'app:getInfo': { req: Empty; res: { appVersion: string; ipcContractVersion: number; ffmpegVersion: string; ffmpegBuildconf: string; licensesDir: string } };
  'dialog:openMedia': { req: { multi: true }; res: PickedPaths };
  'dialog:openProject': { req: Empty; res: PathResult };
  /** v4 (P10): a `.srt` picked in the panel gets a READ grant, so `subtitle:importSrt` can pass the path guard. Other files: `{ path: null }`. */
  'dialog:openSubtitle': { req: Empty; res: PathResult };
  'dialog:saveProject': { req: { suggestedName: string }; res: PathResult };
  'dialog:saveExport': { req: { suggestedName: string; ext: 'mp4' | 'srt' }; res: PathResult };
  'dialog:pickFolder': { req: Empty; res: PathResult };
  /** Q3 (owner-approved 2026-11-12): paths of Finder drops, resolved in preload by webUtils.getPathForFile. */
  'dialog:registerDropped': { req: { paths: string[] }; res: PickedPaths };
  'settings:get': { req: Empty; res: AppSettings };
  'settings:set': { req: Partial<AppSettings>; res: AppSettings };
  'recent:list': { req: Empty; res: RecentProject[] };
  'recent:remove': { req: { path: string }; res: Empty };
  'project:open': { req: { path: string }; res: OpenedProject & { migratedFrom?: number } };
  'project:save': { req: { path: string; project: ProjectV1 }; res: { savedAt: string } };
  'project:autosave': { req: { project: ProjectV1; originalPath: string | null }; res: { savedAt: string } };
  'project:listRecovery': { req: Empty; res: { items: RecoveryItem[] } };
  'project:recover': { req: { projectId: string }; res: OpenedProject };
  'project:discardRecovery': { req: { projectId: string }; res: Empty };
  'media:import': { req: { paths: string[]; projectFps: Fps; projectPath?: string }; res: { assets: MediaAsset[]; failed: { path: string; error: AppError }[]; jobs: JobRef[] } };
  'media:ensureDerived': { req: { assets: MediaAsset[]; projectFps: Fps }; res: { jobs: JobRef[] } };
  'media:getDerived': { req: { assetId: string; fingerprintKey: string }; res: DerivedPaths };
  /** v3 (T-011 option A2): one RGBA frame of the ORIGINAL media at `sourceUs`, decoded through the export's seek/scale/pad at width x height. rgba.length = width * height * 4. */
  'media:stillFrame': { req: { asset: MediaAsset; sourceUs: number; fps: Fps; width: number; height: number }; res: { width: number; height: number; rgba: Uint8Array } };
  'media:relinkCheck': { req: { asset: MediaAsset; candidatePath: string }; res: { match: boolean; candidateFingerprint: Fingerprint } };
  'media:relinkSearch': { req: { folder: string; assets: MediaAsset[] }; res: { matches: { assetId: string; path: string }[]; unresolved: string[] } };
  'subtitle:importSrt': { req: { path: string }; res: { cues: SubtitleCue[]; warnings: { line: number; reason: string }[] } };
  'subtitle:exportSrt': { req: { path: string; cues: SubtitleCue[] }; res: Empty };
  'export:start': { req: ExportRequest; res: { jobId: JobId } };
  'job:cancel': { req: { jobId: JobId }; res: Empty };
  'job:list': { req: Empty; res: { jobs: { jobId: JobId; kind: JobKind; assetId?: string; ratio: number }[] } };
  'cache:getUsage': { req: Empty; res: { bytes: number; limitBytes: number } };
  'cache:clear': { req: { scope: 'proxies' | 'all' }; res: { freedBytes: number } };
  'update:check': { req: Empty; res: { available: boolean; version?: string } };
  'update:install': { req: Empty; res: Empty };
}

type JobEventBase = { jobId: JobId; kind: JobKind; assetId?: string };
export interface IpcEvents {
  'job:progress': JobEventBase & { ratio: number; outTimeUs: number; speed?: number; etaSec?: number };
  'job:done': JobEventBase & { result: { outputPath?: string } };
  'job:failed': JobEventBase & { error: AppError }; // cancel => error.code = 'JOB_CANCELLED'
  'update:available': { version: string };
  'update:downloaded': { version: string };
  'app:beforeQuit': { hasRunningExport: boolean };
}

export type ChannelName = keyof IpcChannels;
export type EventName = keyof IpcEvents;

export interface WindowApi {
  invoke<C extends ChannelName>(c: C, req: IpcChannels[C]['req']): Promise<Result<IpcChannels[C]['res']>>;
  on<E extends EventName>(e: E, cb: (p: IpcEvents[E]) => void): () => void;
  /** Q3: resolves real paths of dropped Finder files (sandbox has no File.path) and registers them with main's path guard. */
  registerDroppedFiles(files: File[]): Promise<Result<PickedPaths>>;
}

// Runtime whitelists (preload + main router). The compile-time check below fails if a list drifts from the interfaces.
export const IPC_CHANNEL_NAMES = [
  'app:getInfo', 'dialog:openMedia', 'dialog:openProject', 'dialog:openSubtitle', 'dialog:saveProject', 'dialog:saveExport', 'dialog:pickFolder', 'dialog:registerDropped',
  'settings:get', 'settings:set', 'recent:list', 'recent:remove',
  'project:open', 'project:save', 'project:autosave', 'project:listRecovery', 'project:recover', 'project:discardRecovery',
  'media:import', 'media:ensureDerived', 'media:getDerived', 'media:stillFrame', 'media:relinkCheck', 'media:relinkSearch',
  'subtitle:importSrt', 'subtitle:exportSrt', 'export:start', 'job:cancel', 'job:list', 'cache:getUsage', 'cache:clear',
  'update:check', 'update:install',
] as const;
export const IPC_EVENT_NAMES = ['job:progress', 'job:done', 'job:failed', 'update:available', 'update:downloaded', 'app:beforeQuit'] as const;

type ListDrift<Declared extends string, Listed extends string> = [Exclude<Declared, Listed>, Exclude<Listed, Declared>] extends [never, never] ? true : never;
export const CONTRACT_LISTS_ARE_EXHAUSTIVE: [ListDrift<ChannelName, (typeof IPC_CHANNEL_NAMES)[number]>, ListDrift<EventName, (typeof IPC_EVENT_NAMES)[number]>] = [true, true];

const channelSet: ReadonlySet<string> = new Set(IPC_CHANNEL_NAMES);
const eventSet: ReadonlySet<string> = new Set(IPC_EVENT_NAMES);
export function isChannelName(name: string): name is ChannelName {
  return channelSet.has(name);
}
export function isEventName(name: string): name is EventName {
  return eventSet.has(name);
}
