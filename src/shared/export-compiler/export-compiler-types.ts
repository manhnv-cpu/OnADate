// Contract between compileExport (shared, pure) and main (src/main/export). The compiler returns data only; main adds the
// spawn-policy flags (`-protocol_whitelist`/`-format_whitelist` before every `-i`, buildInputArgs) and runs the passes as job steps.
import type { ExportPresetId, ExportQuality, ProjectV1 } from '../project/project-types';
import type { SegmentRule } from './segment-plan';

export interface RasterRef {
  refId: string;
  path: string;
  width: number;
  height: number;
}

/** `preArgs` go in front of the whitelist flags and `-i <path>`: `-ss`/`-t` of a clip, `-f concat` of the segment list. */
export interface ExportInput {
  path: string;
  preArgs: string[];
  kind: 'media' | 'image' | 'concat';
}

export interface ExportCompileInput {
  project: ProjectV1;
  presetId: ExportPresetId;
  quality: ExportQuality;
  burnSubtitles: boolean;
  rasters: RasterRef[];
  /** assetId -> canonical readable path, resolved and vetted by main. */
  assetPaths: Record<string, string>;
  /** Where the muxed file is written (`<output>.part.mp4`). */
  outputPartPath: string;
  /** Absolute directory for the audio file, the segment files and the concat list. */
  tmpDir: string;
  segmentRule?: SegmentRule;
}

/** One ffmpeg process. `outputArgs` ends with `-n`, `outputPath`. `weight` shares the progress bar between passes. */
export interface ExportPass {
  inputs: ExportInput[];
  filterGraph: string | null;
  outputArgs: string[];
  outputPath: string;
  durationUs: number;
  weight: number;
  /** Video segments only: the number of frames the file at `outputPath` must hold (`-frames:v` only caps it; main counts before the mux). */
  expectFrames?: number;
}

export interface ExportPlan {
  audio: ExportPass | null;
  segments: ExportPass[];
  mux: ExportPass;
  extraFiles: { path: string; contents: string }[];
  durationUs: number;
}

/** `[label]` names in a graph are written without brackets here; `chain` adds them. Stream inputs are `<index>:v` / `<index>:a`. */
export interface GraphBuilder {
  input(i: ExportInput): number;
  chain(inLabels: string[], filters: string[]): string;
  toGraph(): string;
  inputs(): ExportInput[];
}
