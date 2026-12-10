// An ExportPlan becomes ONE job whose steps are the passes: audio, video segments, mux. The compiler (shared) gives data;
// the flags that the spawn policy requires on every input (`-protocol_whitelist`, `-format_whitelist`) are added here, by
// buildInputArgs, the only way the app names an input. No step sets a timeout: each process gets defaultJobTimeoutMs of its
// own duration from the runner, on the suspend-aware timers (this file starts no timer).
import type { ExportInput, ExportPass, ExportPlan } from '@shared/export-compiler/export-compiler-types';
import { buildInputArgs } from '../ffmpeg/ffmpeg-spawn-policy';
import type { JobSpec, JobStep } from '../jobs/job-types';

export interface ExportJobSpecOptions {
  partPath: string;
  tmpDir: string;
  /** Publishes the finished `.part` (finalizeExportOutput). It runs after ffmpeg exited 0. */
  onSuccess: () => Promise<{ outputPath?: string }>;
  onSettled: () => void;
  /** Temp files no pass reads (raster PNGs of text that is not burned in): still deleted with the rest. */
  extraTempPaths?: string[];
}

const WHITELIST: Record<ExportInput['kind'], string | undefined> = { media: undefined, image: 'image2', concat: 'concat,mov' };
export const inputArgs = (i: ExportInput): string[] => [...i.preArgs, ...buildInputArgs(i.path, WHITELIST[i.kind])];

function stepOf(pass: ExportPass): JobStep {
  const graph = pass.filterGraph === null ? [] : ['-filter_complex', pass.filterGraph];
  return {
    args: [...pass.inputs.flatMap(inputArgs), ...graph, ...pass.outputArgs],
    durationUs: pass.durationUs,
    weight: pass.weight,
    ...(pass.expectFrames === undefined ? {} : { verifyFrames: { path: pass.outputPath, frames: pass.expectFrames } }),
  };
}

export function buildExportJobSpec(plan: ExportPlan, o: ExportJobSpecOptions): JobSpec {
  const passes = [...(plan.audio ? [plan.audio] : []), ...plan.segments, plan.mux];
  const prefix = `${o.tmpDir.replace(/\/+$/, '')}/`;
  // Every file the export puts in its temp dir: the runner deletes them before it reports the result, then onSettled removes the dir.
  const candidates = [...(o.extraTempPaths ?? []), ...plan.extraFiles.map((f) => f.path), ...passes.slice(0, -1).map((p) => p.outputPath), ...passes.flatMap((p) => p.inputs.map((i) => i.path))];
  const tempPaths = [...new Set(candidates.filter((p) => p.startsWith(prefix)))];
  return {
    kind: 'export',
    bin: 'ffmpeg',
    args: [],
    steps: passes.map(stepOf),
    durationUs: plan.durationUs,
    partPath: o.partPath, // never outputPath: the runner renames part -> output BEFORE onSuccess, which would skip the identity check
    tempPaths,
    onSuccess: o.onSuccess,
    onSettled: o.onSettled,
  };
}
