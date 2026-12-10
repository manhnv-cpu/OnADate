// Shared setup of the export integration tests: the media harness (real ffmpeg, real fixtures, real job runner) plus the real
// export service with a fake power-save blocker, and helpers that read an exported file back (ffprobe, frame codes).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SegmentRule } from '@shared/export-compiler/segment-plan';
import type { AppError, ExportRequest, IpcEvents, JobId, Result } from '@shared/ipc-contract';
import type { ExportPresetId, ExportQuality, MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { createCountingBlocker } from '../../../src/main/export/export-power-blocker';
import { createExportService } from '../../../src/main/export/export-service';
import { allowWrite, clearGrants } from '../../../src/main/security/path-guard';
import { ffprobeJson, setupMediaHarness, VENDOR_BIN } from '../media/media-harness';
import type { MediaHarness } from '../media/media-harness';
import { makeAsset } from '../../support/project-builder';

export type JobOutcome = { done: true; outputPath?: string } | { done: false; error: AppError };

export interface ExportHarness extends MediaHarness {
  exportTmp: string;
  blocker: ReturnType<typeof createCountingBlocker>;
  /** A granted copy of a fixture as a project asset (probe fields as the fixture's generator made it). */
  asset(fixtureName: string, probe?: Partial<MediaAsset['probe']>): MediaAsset;
  /** A write-granted path under the harness dir (what dialog:saveExport would have returned). */
  outPath(name: string): string;
  /** `rasters` = the text pictures of the request (ExportRequest.rasters); `burnSubtitles` defaults to true. */
  start(project: ProjectV1, o?: { out?: string; presetId?: ExportPresetId; quality?: ExportQuality; overwrite?: boolean; outputPath?: string; rasters?: ExportRequest['rasters']; burnSubtitles?: boolean }): Promise<Result<{ jobId: JobId }>>;
  wait(jobId: JobId, timeoutMs?: number): Promise<JobOutcome>;
  /** start() + wait(); throws when the export did not start. `waitTimeoutMs` is wait()'s deadline (default 600 s). */
  run(project: ProjectV1, o?: Parameters<ExportHarness['start']>[1], waitTimeoutMs?: number): Promise<{ jobId: JobId; outcome: JobOutcome; output: string }>;
}

export function setupExportHarness(o: { segmentRule?: SegmentRule } = {}): ExportHarness {
  const media = setupMediaHarness();
  const exportTmp = join(media.dir, 'export-tmp');
  mkdirSync(exportTmp, { recursive: true });
  const blocker = createCountingBlocker({ start: () => 1, stop: () => undefined });
  const service = createExportService({ runner: media.runner, blocker, exportTmp, segmentRule: o.segmentRule });
  const outPath = (name: string): string => {
    const path = join(media.dir, 'out', name);
    mkdirSync(join(media.dir, 'out'), { recursive: true });
    return allowWrite(path);
  };
  const start: ExportHarness['start'] = (project, opts = {}) =>
    service.start({
      project,
      presetId: opts.presetId ?? '1080p',
      quality: opts.quality ?? 1,
      burnSubtitles: opts.burnSubtitles ?? true,
      outputPath: opts.outputPath ?? outPath(opts.out ?? 'export.mp4'),
      overwrite: opts.overwrite ?? false,
      rasters: opts.rasters ?? [],
    } satisfies ExportRequest);
  const wait: ExportHarness['wait'] = async (jobId, timeoutMs = 600_000) => {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      for (const e of media.events) {
        const p = e.payload as { jobId?: string };
        if (p.jobId !== jobId) continue;
        if (e.name === 'job:done') return { done: true, outputPath: (e.payload as IpcEvents['job:done']).result.outputPath };
        if (e.name === 'job:failed') return { done: false, error: (e.payload as IpcEvents['job:failed']).error };
      }
      if (Date.now() > deadline) throw new Error('export did not finish in time');
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  return {
    ...media,
    exportTmp,
    blocker,
    asset: (name, probe) => {
      const originalPath = media.place(name, name);
      return makeAsset({ originalPath, probe: { ...makeAsset().probe, ...probe } });
    },
    outPath,
    start,
    wait,
    async run(project, opts, waitTimeoutMs) {
      const output = opts?.outputPath ?? outPath(opts?.out ?? 'export.mp4');
      const started = await start(project, { ...opts, outputPath: output });
      if (!started.ok) throw new Error(`export did not start: ${started.error.code} ${JSON.stringify(started.error.details ?? {})}`);
      return { jobId: started.data.jobId, outcome: await wait(started.data.jobId, waitTimeoutMs), output };
    },
    cleanup: () => {
      clearGrants();
      media.cleanup();
    },
  };
}

const ffmpeg = (args: string[], maxBuffer = 1 << 30): Buffer => execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', ...args], { maxBuffer });

/** Frame-code (scripts/fixtures/frame-code.mjs) of every video frame of `file`, in display order. Decodes at 480x270 gray. */
export async function frameCodes(file: string): Promise<number[]> {
  const { decodeFrameCode } = (await import(pathToFileURL(resolve(__dirname, '../../../scripts/fixtures/frame-code.mjs')).href)) as { decodeFrameCode(gray: Uint8Array, w: number, h: number): number };
  const w = 480;
  const h = 270;
  const raw = ffmpeg(['-i', file, '-an', '-vf', `scale=w=${w}:h=${h}:flags=bilinear,format=pix_fmts=gray`, '-f', 'rawvideo', '-']);
  const codes: number[] = [];
  for (let at = 0; at + w * h <= raw.length; at += w * h) codes.push(decodeFrameCode(raw.subarray(at, at + w * h), w, h));
  return codes;
}

export interface StreamFacts {
  video?: { codec_name: string; width: number; height: number; avg_frame_rate: string; r_frame_rate: string; nb_frames: number; pix_fmt: string };
  audio?: { codec_name: string; sample_rate: number; channels: number };
  formatName: string;
  bitRate: number;
  durationS: number;
}
export function probeFacts(file: string): StreamFacts {
  const j = ffprobeJson(file, 'stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels:format=format_name,bit_rate,duration');
  const pick = (type: string): Record<string, string | number> | undefined => j.streams.find((s) => s.codec_type === type);
  const v = pick('video');
  const a = pick('audio');
  return {
    ...(v ? { video: { codec_name: String(v.codec_name), width: Number(v.width), height: Number(v.height), avg_frame_rate: String(v.avg_frame_rate), r_frame_rate: String(v.r_frame_rate), nb_frames: Number(v.nb_frames), pix_fmt: String(v.pix_fmt) } } : {}),
    ...(a ? { audio: { codec_name: String(a.codec_name), sample_rate: Number(a.sample_rate), channels: Number(a.channels) } } : {}),
    formatName: String(j.format.format_name),
    bitRate: Number(j.format.bit_rate),
    durationS: Number(j.format.duration),
  };
}
