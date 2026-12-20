// export:start. Order: validate -> grants -> identity (S-03) -> temp dir -> compileExport -> identity again -> ONE job whose steps
// are the passes -> publish the `.part` from onSuccess (finalizeExportOutput). Errors are typed and fixed-text; ffmpeg's stderr never
// reaches AppError, toast or lastExport (S-01 rule 3): the runner logs a redacted tail, this file logs codes only.
import { constants, rmdirSync } from 'node:fs';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportPlan, RasterRef } from '@shared/export-compiler/export-compiler-types';
import type { SegmentRule } from '@shared/export-compiler/segment-plan';
import { presetMatchesAspect } from '@shared/export-presets';
import { fail, ok } from '@shared/app-error';
import type { ExportRequest, JobId, Result } from '@shared/ipc-contract';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import { frameToUs } from '@shared/time';
import { log } from '../logging/logger';
import { logCode } from '../jobs/error-code';
import { JobResultError, JobRunnerClosedError } from '../jobs/job-errors';
import type { JobRunner } from '../jobs/job-types';
import { checkAssetFile } from '../media/image-file-check';
import { resolveAllowed } from '../security/path-guard';
import { guardAudioPass } from './export-audio-guard';
import type { ProbeAudioPass } from './export-audio-guard';
import { buildExportJobSpec } from './export-job-spec';
import { enqueueExportJob } from './export-power-blocker';
import { checkRasters } from './export-raster-check';
import { exists, finalizeExportOutput, isInput, uniquePartPath } from './export-publish';
import type { PowerSaveBlockerLike } from './export-power-blocker';

export interface ExportServiceDeps {
  runner: JobRunner;
  blocker: PowerSaveBlockerLike;
  exportTmp: string;
  /** FFMPEG_NOT_FOUND up front instead of a failed job later. */
  resolvePaths?: () => { ok: true } | { ok: false; error: { code: string } };
  /** Tests only (short segments for the seam tests). Production uses DEFAULT_SEGMENT_RULE. */
  segmentRule?: SegmentRule;
  /** Tests only: the random part of the `.part` name (default: 6 random bytes as hex). */
  partSuffix?: () => string;
  /** Tests only: reads the audio pass file for the T-065 guard. Production uses ffprobe (probeAudioPass). */
  probeAudio?: ProbeAudioPass;
}

export { finalizeExportOutput } from './export-publish';

const refuse = (reason: string, message = 'The export request is not valid'): Result<never> => fail('VALIDATION_ERROR', message, { reason });
export function createExportService(d: ExportServiceDeps): { start(r: ExportRequest): Promise<Result<{ jobId: JobId }>>; hasRunningExport(): boolean } {
  let starting = false; // from the first check of start() until the job is in the runner (or start failed): the temp dir exists in this window
  const hasRunningExport = (): boolean => starting || d.runner.list().some((j) => j.kind === 'export');

  async function discard(tmpDir: string): Promise<void> {
    await rm(tmpDir, { recursive: true, force: true }).catch((err: unknown) => log.warn('export temp dir not removed', { code: logCode(err) }));
  }

  async function assetPathsOf(r: ExportRequest): Promise<Result<Record<string, string>>> {
    const used = new Set(r.project.clips.map((c) => c.assetId));
    const paths: Record<string, string> = {};
    for (const asset of r.project.assets.filter((a) => used.has(a.id))) {
      const path = resolveAllowed(asset.originalPath, 'read');
      if (path === null) return fail('MEDIA_NOT_FOUND', 'A media file of the project is not available', { reason: 'not-granted' });
      try {
        await access(path, constants.R_OK);
      } catch (err) {
        return fail('MEDIA_NOT_FOUND', 'A media file of the project is not available', { reason: (err as NodeJS.ErrnoException).code === 'EACCES' ? 'unreadable' : 'missing' });
      }
      const checked = await checkAssetFile(asset.kind, path); // audit T-111 S-01: kind vs extension, picture header + size, before any spawn
      if (!checked.ok) return checked;
      paths[asset.id] = path;
    }
    return ok(paths);
  }

  /** One at a time (checkRasters capped the total, this keeps the disk and the page cache from taking all of it at once). `wx`: never over an existing file. */
  async function writeRasters(r: ExportRequest, tmpDir: string): Promise<RasterRef[]> {
    const written: RasterRef[] = [];
    for (const x of r.rasters) {
      const path = join(tmpDir, `raster-${x.refId}.png`); // refId is a uuid, proven by the request schema
      await writeFile(path, x.png, { flag: 'wx', mode: 0o600 });
      written.push({ refId: x.refId, path, width: x.width, height: x.height });
    }
    return written;
  }

  async function run(r: ExportRequest): Promise<Result<{ jobId: JobId }>> {
    if (!presetMatchesAspect(r.presetId, r.project.settings.aspect)) return refuse('preset-aspect', 'The preset does not match the project aspect');
    if (checkProjectConstraints(r.project).length > 0) return refuse('project-invalid');
    // S-03: every picture is one the project shows, a real PNG of the declared size, within the byte caps (nothing is written before this)
    const rasterVerdict = checkRasters(r);
    if (!rasterVerdict.ok) return rasterVerdict;
    const found = d.resolvePaths?.();
    if (found && !found.ok) return fail('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable');
    const output = resolveAllowed(r.outputPath, 'write');
    if (output === null) return refuse('not-granted', 'The export destination was not chosen in a save dialog');
    if (!/\.mp4$/i.test(output)) return refuse('extension');
    try {
      await access(dirname(output), constants.W_OK);
    } catch {
      return refuse('not-writable', 'The export destination cannot be written');
    }
    const assets = await assetPathsOf(r);
    if (!assets.ok) return assets;
    const present = await exists(output);
    // is-input first: "already exists" would invite an overwrite, and overwriting an input destroys the source media (S-03)
    if (present && isInput(output, Object.values(assets.data))) return fail('EXPORT_OUTPUT_EXISTS', 'The output file is also an input of this project: export to another name', { reason: 'is-input' });
    if (present && !r.overwrite) return fail('EXPORT_OUTPUT_EXISTS', 'A file with that name already exists', { reason: 'exists' });

    const partPath = await uniquePartPath(output, d.partSuffix);
    if (partPath === null) return fail('INTERNAL', 'The export could not be started');
    let tmpDir = '';
    try {
      await mkdir(d.exportTmp, { recursive: true });
      tmpDir = await mkdtemp(join(d.exportTmp, 'export-'));
      const rasters = await writeRasters(r, tmpDir);
      const compiled = compileExport({ project: r.project, presetId: r.presetId, quality: r.quality, burnSubtitles: r.burnSubtitles, rasters, assetPaths: assets.data, outputPartPath: partPath, tmpDir, segmentRule: d.segmentRule });
      if (!compiled.ok) return await discard(tmpDir).then(() => compiled);
      const plan: ExportPlan = compiled.data;
      const inputs = [...new Set([...[plan.audio, ...plan.segments, plan.mux].flatMap((p) => p?.inputs.map((i) => i.path) ?? []), ...plan.extraFiles.map((f) => f.path)])];
      if (present && isInput(output, inputs)) return await discard(tmpDir).then(() => fail('EXPORT_OUTPUT_EXISTS', 'The output file is also an input of this project: export to another name', { reason: 'is-input' }));
      for (const f of plan.extraFiles) await writeFile(f.path, f.contents, { flag: 'wx', mode: 0o600 });
      const dir = tmpDir;
      const started: { jobId?: JobId } = {}; // set right after enqueue; onSuccess runs after the job's steps, so it is there by then (only used in a log line)
      const spec = buildExportJobSpec(plan, {
        partPath,
        tmpDir: dir,
        extraTempPaths: rasters.map((x) => x.path),
        onSuccess: async () => {
          await guardAudioPass(plan.audio, { frameUs: frameToUs(1, r.project.settings.fps), probe: d.probeAudio, jobId: started.jobId }); // before anything is published (T-065)
          const published = await finalizeExportOutput(partPath, output, inputs, r.overwrite);
          if (!published.ok) throw new JobResultError(published.error);
          return { outputPath: output };
        },
        onSettled: () => {
          try {
            rmdirSync(dir); // the runner deleted every listed file first; not recursive on purpose
          } catch (err) {
            log.warn('export temp dir not removed', { code: logCode(err) });
          }
        },
      });
      started.jobId = enqueueExportJob(d.runner, d.blocker, spec);
      return ok({ jobId: started.jobId });
    } catch (err) {
      log.error('export could not start', { code: logCode(err) });
      if (tmpDir) await discard(tmpDir);
      if (err instanceof JobRunnerClosedError) return fail('INTERNAL', 'BETO is closing');
      return fail((err as NodeJS.ErrnoException).code === 'ENOSPC' ? 'DISK_FULL' : 'INTERNAL', (err as NodeJS.ErrnoException).code === 'ENOSPC' ? 'The disk is full' : 'The export could not be started');
    }
  }

  return {
    hasRunningExport,
    async start(r) {
      if (hasRunningExport()) return fail('JOB_RUNNING', 'An export is already running');
      starting = true;
      try {
        return await run(r);
      } finally {
        starting = false;
      }
    },
  };
}
