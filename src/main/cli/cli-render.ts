// beto-cli `render <p.beto.json> <out.mp4> --preset <id> --quality 0|1|2 [--burn-subtitles]` (FR-001 AC 3). It calls the app's own createExportService
// (compileExport, spawn policy, S-01 validator, raster checks, S-03 output rules, publish), so the file equals the app's export; the CLI adds no
// filter, demuxer or whitelist value. Text and subtitle pictures come from `deps.rasterize` (a hidden page running the app's rasterizer, ADR-005).
// stdout: JSON lines `{type: progress}` ..., then `{type: done, outputPath}` (exit 0) or `{type: error, code, reason?}` (exit 1; 130 when cancelled).
// stderr: `{code, message}` for the two exit-2 cases (project file unreadable, preset id unknown), like `validate`. Never any ffmpeg output (S-01 rule 3).
// A project path that is not a regular file (a pipe, a device) is refused by readProjectForCli before any open: `{type: error, code: VALIDATION_ERROR, reason: project-not-regular-file}`, exit 1.
// Grants: read = the assets of the project (openProjectFile), write = exactly the output path. The export's temp files live in a folder of its own
// under `tmpRoot` (not the app's export-tmp, which a running BETO sweeps at startup), mode 0700, removed at the end.
import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ExportRequest, Result } from '@shared/ipc-contract';
import type { ExportPresetId, ProjectV1 } from '@shared/project/project-types';
import { requiredRasterIds } from '@shared/text-overlay/overlay-spans';
import { createExportService } from '../export/export-service';
import type { PowerSaveBlockerLike } from '../export/export-power-blocker';
import type { FfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { createJobRunner } from '../jobs/job-runner';
import type { JobRunnerDeps } from '../jobs/job-runner';
import type { JobLogger } from '../jobs/job-errors';
import type { JobRunner } from '../jobs/job-types';
import { openProjectFile } from '../project/project-file-service';
import { allowRead, allowWrite, canonicalPath } from '../security/path-guard';
import type { CliCommand } from './cli-args';
import { cliErrorLine, createCliJobEvents } from './cli-job-events';
import type { CliErrorLine } from './cli-job-events';
import { CLI_EXIT, writeJsonLine } from './cli-output';
import { checkPresetForProject } from './cli-preset-check';
import { readProjectForCli } from './cli-validate';

type RenderCommand = Extract<CliCommand, { name: 'render' }>;
type Rasters = ExportRequest['rasters'];

export interface CliRenderDeps {
  rasterize(project: ProjectV1, presetId: ExportPresetId, burn: boolean): Promise<Rasters>;
  tmpRoot: string;
  out: NodeJS.WritableStream;
  err: NodeJS.WritableStream;
  resolvePaths: () => Result<FfmpegPaths>;
  blocker: PowerSaveBlockerLike;
  log: JobLogger;
  /** SIGINT / SIGTERM: aborting cancels the running job (or the step before it) and the result is JOB_CANCELLED, exit 130. */
  signal?: AbortSignal;
  /** Tests only: wraps the runner to see the jobs it is given. Default createJobRunner. */
  createRunner?: (d: JobRunnerDeps) => JobRunner;
  /** Tests only: the two reads of the project file (default readProjectForCli and openProjectFile), to make one of them hang. */
  readProject?: (path: string) => ReturnType<typeof readProjectForCli>;
  openProject?: typeof openProjectFile;
}

const RASTER_REASON = /^RASTER_[A-Z_]+$/; // the renderer's own status words (collect-export-rasters.ts); anything else is a generic failure
const aborted = (d: CliRenderDeps): boolean => d.signal?.aborted === true;

function finish(d: CliRenderDeps, line: Record<string, unknown> | CliErrorLine, exit: number): number {
  writeJsonLine(d.out, line);
  return exit;
}
const cancelled = (d: CliRenderDeps): number => finish(d, { type: 'error', code: 'JOB_CANCELLED' }, CLI_EXIT.INTERRUPTED);
const usage = (d: CliRenderDeps, code: string, message: string): number => (writeJsonLine(d.err, { code, message }), CLI_EXIT.USAGE);

/** Resolves with `work`, or with null as soon as the signal aborts (the abandoned work is left to the process exit). */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T | null> {
  if (!signal) return work;
  if (signal.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve, reject) => {
    signal.addEventListener('abort', () => resolve(null), { once: true });
    work.then(resolve, reject);
  });
}

async function rastersFor(cmd: RenderCommand, project: ProjectV1, presetId: ExportPresetId, d: CliRenderDeps): Promise<Rasters | number> {
  if (requiredRasterIds(project, cmd.burnSubtitles).length === 0) return [];
  try {
    const rasters = await unlessAborted(d.rasterize(project, presetId, cmd.burnSubtitles), d.signal);
    return rasters ?? cancelled(d);
  } catch (err) {
    const word = err instanceof Error && RASTER_REASON.test(err.message) ? err.message.toLowerCase().replaceAll('_', '-') : 'raster-failed';
    return finish(d, { type: 'error', code: 'INTERNAL', reason: word }, CLI_EXIT.FAILED);
  }
}

/** The export itself, inside a temp folder the caller removes. Returns the exit code. */
async function exportProject(cmd: RenderCommand, project: ProjectV1, presetId: ExportPresetId, output: string, exportTmp: string, d: CliRenderDeps): Promise<number> {
  const rasters = await rastersFor(cmd, project, presetId, d);
  if (typeof rasters === 'number') return rasters;
  const events = createCliJobEvents(d.out);
  const runner = (d.createRunner ?? createJobRunner)({ resolvePaths: d.resolvePaths, emit: events.emit, log: d.log });
  const service = createExportService({ runner, blocker: d.blocker, exportTmp, resolvePaths: d.resolvePaths });
  const cancel = (): void => void runner.cancelAll();
  d.signal?.addEventListener('abort', cancel, { once: true });
  try {
    const started = await service.start({ project, presetId, quality: cmd.quality, burnSubtitles: cmd.burnSubtitles, outputPath: output, overwrite: false, rasters });
    if (!started.ok) return aborted(d) ? cancelled(d) : finish(d, cliErrorLine(started.error), CLI_EXIT.FAILED);
    events.watch(started.data.jobId);
    if (aborted(d)) cancel(); // the signal came while the export was starting
    const outcome = await events.wait(started.data.jobId);
    if (outcome.done) return finish(d, { type: 'done', outputPath: outcome.outputPath ?? output }, CLI_EXIT.OK);
    return outcome.error.code === 'JOB_CANCELLED' ? cancelled(d) : finish(d, cliErrorLine(outcome.error), CLI_EXIT.FAILED);
  } finally {
    d.signal?.removeEventListener('abort', cancel);
  }
}

export async function runCliRender(cmd: RenderCommand, d: CliRenderDeps): Promise<number> {
  if (aborted(d)) return cancelled(d);
  const read = await unlessAborted((d.readProject ?? readProjectForCli)(cmd.project), d.signal);
  if (read === null) return cancelled(d);
  if (read.notRegularFile) return finish(d, { type: 'error', code: 'VALIDATION_ERROR', reason: 'project-not-regular-file' }, CLI_EXIT.FAILED);
  if (read.unreadable) {
    const first = read.errors[0];
    return usage(d, first?.code ?? 'PROJECT_FILE_NOT_FOUND', first?.message ?? 'The project file cannot be read');
  }
  if (!read.ok || read.project === undefined) {
    return finish(d, { type: 'error', code: read.errors[0]?.code ?? 'SCHEMA_INVALID', reason: 'project-invalid', errors: read.errors }, CLI_EXIT.FAILED);
  }
  const mismatch = checkPresetForProject(read.project, cmd.presetId);
  if (mismatch?.code === 'PRESET_UNKNOWN') return usage(d, mismatch.code, mismatch.message);
  if (mismatch) return finish(d, { type: 'error', code: 'VALIDATION_ERROR', reason: mismatch.code }, CLI_EXIT.FAILED);
  const presetId = Object.values(EXPORT_PRESETS).find((p) => p.id === cmd.presetId)?.id;
  const projectPath = canonicalPath(cmd.project);
  if (presetId === undefined || projectPath === null) return usage(d, 'USAGE', 'The project or the preset cannot be used');

  // grants: read the project's assets (as the app does when it opens the file), write exactly the output path
  const opened = await unlessAborted((d.openProject ?? openProjectFile)(projectPath, { grant: allowRead }), d.signal);
  if (opened === null) return cancelled(d);
  if (!opened.ok) return finish(d, cliErrorLine(opened.error), CLI_EXIT.FAILED);
  let output: string;
  try {
    output = allowWrite(cmd.output);
  } catch {
    return usage(d, 'USAGE', 'The output path cannot be used');
  }

  const exportTmp = await mkdtemp(join(d.tmpRoot, 'beto-cli-export-')); // mode 0700 from mkdtemp
  try {
    await chmod(exportTmp, 0o700);
    return await exportProject(cmd, opened.data.project, presetId, output, exportTmp, d);
  } finally {
    await rm(exportTmp, { recursive: true, force: true });
  }
}
