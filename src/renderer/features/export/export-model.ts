// Pure rules of the export dialog: which presets a project may use, what the dialog starts with, and how job events move one export run.
// No window, no store: export-flow.ts and the components call these.
import type { ErrorCode, IpcEvents } from '@shared/ipc-contract';
import { EXPORT_PRESETS, presetMatchesAspect } from '@shared/export-presets';
import type { ExportPresetId, LastExport, ProjectV1 } from '@shared/project/project-types';
import { rasterRefusalKey } from '../text/raster-refusal';

/** Every preset, in table order (1080 first for each aspect, so it is the default choice). */
export const ALL_PRESETS = Object.keys(EXPORT_PRESETS) as readonly ExportPresetId[];

/** Only the presets whose aspect equals the project's: a 9:16 preset on a 16:9 project is refused by main too (FR-026). */
export function presetsForAspect(aspect: ProjectV1['settings']['aspect']): ExportPresetId[] {
  return ALL_PRESETS.filter((id) => presetMatchesAspect(id, aspect));
}

/** The last export's choices when they still fit the project's aspect, else the first preset that fits, quality "Vừa", subtitles burnt in. */
export function initialSettings(project: ProjectV1): LastExport {
  const allowed = presetsForAspect(project.settings.aspect);
  const last = project.lastExport;
  if (last !== null && allowed.includes(last.presetId)) return { ...last };
  return { presetId: allowed[0] ?? '1080p', quality: 1, burnSubtitles: true };
}

export const presetLabel = (id: ExportPresetId): string => `${EXPORT_PRESETS[id].width}x${EXPORT_PRESETS[id].height}`;

export type ExportPhase = 'idle' | 'running' | 'done' | 'failed' | 'cancelled';
export interface ExportRun {
  phase: ExportPhase;
  jobId: string | null;
  ratio: number;
  etaSec: number | null;
  error: ErrorCode | null;
  /** Why main refused or failed, when it said (`details.reason`): only a short code, never a path or ffmpeg text. */
  reason: string | null;
  outputPath: string | null;
  /** The project the export started from: `lastExport` is written only to it, whatever project is open when the job ends (review L-2). */
  projectId: string | null;
}
export const IDLE_RUN: ExportRun = { phase: 'idle', jobId: null, ratio: 0, etaSec: null, error: null, reason: null, outputPath: null, projectId: null };

export type ExportJobEvent =
  | { name: 'job:progress'; payload: IpcEvents['job:progress'] }
  | { name: 'job:done'; payload: IpcEvents['job:done'] }
  | { name: 'job:failed'; payload: IpcEvents['job:failed'] };

/** Events of other jobs (previews, imports) are ignored; progress never goes backwards; a finished run ignores late events. */
export function reduceExportRun(run: ExportRun, e: ExportJobEvent): ExportRun {
  if (run.phase !== 'running' || e.payload.jobId !== run.jobId) return run;
  if (e.name === 'job:progress') return { ...run, ratio: Math.max(run.ratio, Math.min(1, e.payload.ratio)), etaSec: e.payload.etaSec ?? run.etaSec };
  if (e.name === 'job:done') return { ...run, phase: 'done', ratio: 1, etaSec: null, outputPath: e.payload.result.outputPath ?? run.outputPath };
  const { code, details } = e.payload.error;
  const reason = typeof details?.['reason'] === 'string' ? details['reason'] : null;
  return { ...run, phase: code === 'JOB_CANCELLED' ? 'cancelled' : 'failed', etaSec: null, error: code, reason };
}

/** "1:05" / "12:30" / "1:02:03"; null when main has no estimate yet. */
export function formatEta(sec: number | null): string | null {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return null;
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const KNOWN_ERRORS: readonly ErrorCode[] = [
  'VALIDATION_ERROR', 'MEDIA_NOT_FOUND', 'FFMPEG_NOT_FOUND', 'FFMPEG_EXIT_NONZERO', 'FFMPEG_CRASHED', 'JOB_STALLED', 'JOB_RUNNING',
  'EXPORT_OUTPUT_EXISTS', 'DISK_FULL', 'IO_PERMISSION_DENIED', 'INTERNAL',
];
/** Locale key of the message for `code` (+ `reason` for the codes that have several causes); anything unknown reads as the generic one.
 *  A refused text picture (VALIDATION_ERROR + `raster-*`) reads as the text feature's message (owner decision D1). */
export function exportErrorKey(code: ErrorCode, reason: string | null): string {
  if (code === 'VALIDATION_ERROR') {
    const raster = rasterRefusalKey(reason);
    if (raster !== null) return raster;
  }
  if (code === 'EXPORT_OUTPUT_EXISTS' && reason === 'is-input') return 'export.error.EXPORT_OUTPUT_EXISTS.is-input';
  if (code === 'MEDIA_NOT_FOUND') return reason === 'not-granted' ? 'export.error.MEDIA_NOT_FOUND.not-granted' : 'export.error.MEDIA_NOT_FOUND';
  return KNOWN_ERRORS.includes(code) ? `export.error.${code}` : 'export.error.generic';
}

/** The save dialog's suggested name (the dialog adds ".mp4"): the project name without path separators or control characters. */
export function suggestedFileName(project: ProjectV1): string {
  const base = [...project.name].map((ch) => (ch < ' ' || '\\/:*?"<>|'.includes(ch) ? ' ' : ch)).join('').trim();
  return base === '' ? 'export' : base;
}
