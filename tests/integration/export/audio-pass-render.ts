// Runs ONLY the audio pass of a compiled export through the real vendored ffmpeg (no video segments: a 50 min timeline would take an hour to
// encode, and the audio pass is where the leading gap lives). Two readings: the PCM of a slice of the mix (sample-exact checks), and the peak RSS
// of the process while it renders the whole mix (memory checks). The pass is the one compileExport produced, run as the export job would run it.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportPass } from '@shared/export-compiler/export-compiler-types';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { VENDOR_BIN } from '../media/media-harness';

const FFMPEG = join(VENDOR_BIN, 'ffmpeg');
export const SAMPLE_RATE = 48_000;
const BASE_ARGS = ['-hide_banner', '-nostdin', '-v', 'error'];

/** The audio pass of `project` as compileExport writes it; throws when the compile is refused or there is no audio pass. */
export function audioPassOf(project: ProjectV1, assets: MediaAsset[]): ExportPass {
  const assetPaths = Object.fromEntries(assets.map((a) => [a.id, a.originalPath]));
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  if (!r.ok) throw new Error(`compile refused: ${JSON.stringify(r.error.details)}`);
  if (!r.data.audio) throw new Error('no audio pass');
  return r.data.audio;
}

const inputArgs = (pass: ExportPass): string[] => pass.inputs.flatMap((i) => [...i.preArgs, '-i', i.path]);
const mixLabel = (pass: ExportPass): string => pass.outputArgs[pass.outputArgs.indexOf('-map') + 1] ?? '';

/** Interleaved stereo f32 samples of the mix between `startSample` (inclusive) and `endSample`, counted from the timeline start. */
export function renderSlice(pass: ExportPass, startSample: number, endSample: number): Float32Array {
  const slice = `${mixLabel(pass)}atrim=start_sample=${startSample}:end_sample=${endSample},asetpts=expr=PTS-STARTPTS[slice]`;
  const raw = execFileSync(FFMPEG, [...BASE_ARGS, ...inputArgs(pass), '-filter_complex', `${pass.filterGraph ?? ''};${slice}`, '-map', '[slice]', '-f', 'f32le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/** Index (in frames, i.e. samples per channel) of the first sample louder than `threshold`, -1 when the slice is silent. */
export function firstSoundFrame(samples: Float32Array, threshold = 0.01): number {
  const i = samples.findIndex((v) => Math.abs(v) > threshold);
  return i < 0 ? -1 : Math.floor(i / 2);
}

const sh = promisify(execFile);
/** Peak resident set size (MB) of ffmpeg while it renders the whole mix to the null muxer, sampled with `ps` every 20 ms. */
export async function peakRssMegabytes(pass: ExportPass): Promise<number> {
  const child = spawn(FFMPEG, [...BASE_ARGS, ...inputArgs(pass), '-filter_complex', pass.filterGraph ?? '', '-map', mixLabel(pass), '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d: Buffer) => void (stderr += d.toString()));
  let exited = false;
  const done = new Promise<number | null>((resolve) => child.on('close', (code) => { exited = true; resolve(code); }));
  let peakKb = 0;
  while (!exited && child.pid !== undefined) {
    const kb = await sh('ps', ['-o', 'rss=', '-p', String(child.pid)]).then((o) => Number(o.stdout.trim()), () => 0);
    if (Number.isFinite(kb)) peakKb = Math.max(peakKb, kb);
    await new Promise((r) => setTimeout(r, 20));
  }
  const code = await done;
  if (code !== 0) throw new Error(`ffmpeg exited ${String(code)}: ${stderr.slice(0, 300)}`);
  return peakKb / 1024;
}
