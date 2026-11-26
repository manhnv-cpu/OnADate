// ffmpeg argument lists for the derived files of an asset (proxy, thumbnail sprite, waveform PCM). Graphs are constants
// with numbers inserted and are checked by assertTypedFilterGraph before use (audit S-01 rule 4). Thumbnails and waveform
// are made FROM the proxy (spike: 1.3 s from the proxy vs 9.1 s from a 4K source, AC-010 <= 5 s). Paths are absolute.
import { THUMB_CELL_HEIGHT, THUMB_CELL_WIDTH, THUMB_INTERVAL_US, thumbnailGrid } from '@shared/thumbnail-sprite';
import type { Fps } from '@shared/time';
import type { MediaProbe } from '@shared/project/project-types';
import { buildInputArgs } from '../ffmpeg/ffmpeg-spawn-policy';
import { assertTypedFilterGraph } from '../ffmpeg/typed-filter-graph';

export { THUMB_INTERVAL_US };
export const DERIVED_FILTERS: ReadonlySet<string> = new Set(['fps', 'scale', 'crop', 'format', 'tile']);
export const PROXY_SHORT_SIDE = 720;
export const WAVEFORM_RATE_HZ = 8000; // analysis rate; peaks are laid out 100 per second
export const PEAKS_PER_SECOND = 100;
export const SAMPLES_PER_PEAK = WAVEFORM_RATE_HZ / PEAKS_PER_SECOND;

export type DerivedKind = 'video' | 'audio';
export const proxyProfile = (kind: DerivedKind, fps: Fps): string => (kind === 'audio' ? 'audio-48k-v1' : `${PROXY_SHORT_SIDE}p-cfr${fps}-v1`);

/** Output size ceilings handed to ffmpeg as `-fs` (audit S-03): the duration is declared by the untrusted file, the disk is not. */
const PROXY_MAX_BYTES = 20 * 1024 ** 3;
const seconds = (durationUs: number): number => (Number.isFinite(durationUs) && durationUs > 0 ? durationUs / 1_000_000 : 0);
/** dur_s x 1.5 MB + 50 MB (the proxy runs at about 0.5 MB/s), at most 20 GiB. */
export const proxyOutputCap = (durationUs: number): number => Math.min(PROXY_MAX_BYTES, Math.ceil(seconds(durationUs) * 1_500_000 + 50_000_000));
/** Mono s16le at WAVEFORM_RATE_HZ is exactly rate x 2 bytes per second; 1.5x and 1 MB of slack. */
export const waveformPcmCap = (durationUs: number): number => Math.min(PROXY_MAX_BYTES, Math.ceil(seconds(durationUs) * WAVEFORM_RATE_HZ * 2 * 1.5) + 1_000_000);

const even = (n: number): number => Math.max(2, Math.floor(n / 2) * 2);

/** Size as displayed (after ffmpeg's autorotate), short side capped at 720, never upscaled, even numbers for h264. */
function scaleFilter(p: MediaProbe): string {
  const swap = p.rotation === 90 || p.rotation === 270;
  const w = (swap ? p.height : p.width) ?? PROXY_SHORT_SIDE;
  const h = (swap ? p.width : p.height) ?? PROXY_SHORT_SIDE;
  if (Math.min(w, h) <= PROXY_SHORT_SIDE) return `scale=w=${even(w)}:h=${even(h)}`;
  return w >= h ? `scale=w=-2:h=${PROXY_SHORT_SIDE}` : `scale=w=${PROXY_SHORT_SIDE}:h=-2`;
}

function checked(graph: string): string {
  assertTypedFilterGraph(graph, DERIVED_FILTERS);
  return graph;
}

export interface ProxyArgsInput {
  inputPath: string;
  outputPath: string;
  kind: DerivedKind;
  probe: MediaProbe;
  fps: Fps;
  arch?: string;
  /** Override of the `-fs` ceiling (tests). */
  capBytes?: number;
}

/** Video: project-fps CFR h264 720p (R-004). Audio-only: AAC 48 kHz stereo. Output is the `.part` path; `-f mp4` because its extension is not `.mp4`. */
export function proxyArgs({ inputPath, outputPath, kind, probe, fps, arch = process.arch, capBytes }: ProxyArgsInput): string[] {
  const common = ['-y', ...buildInputArgs(inputPath), '-map_metadata', '-1', '-map_chapters', '-1'];
  const audio = ['-c:a', 'aac', '-ar', '48000', '-ac', '2'];
  const cap = ['-fs', String(capBytes ?? proxyOutputCap(probe.durationUs))];
  if (kind === 'audio') return [...common, '-vn', '-map', '0:a:0', ...audio, ...cap, '-f', 'mp4', outputPath];
  const graph = checked(`fps=fps=${fps},${scaleFilter(probe)},format=pix_fmts=yuv420p`);
  const quality = arch === 'arm64' ? ['-q:v', '60'] : ['-b:v', '4M']; // VideoToolbox qscale exists on Apple Silicon only (spike OQ-013)
  const maps = probe.hasAudio ? ['-map', '0:v:0', '-map', '0:a:0', ...audio] : ['-map', '0:v:0', '-an'];
  return [...common, ...maps, '-vf', graph, '-fps_mode', 'cfr', '-c:v', 'h264_videotoolbox', ...quality, '-g', '15', '-movflags', '+faststart', ...cap, '-f', 'mp4', outputPath];
}

/** One PNG sprite: one frame per second, fixed 160x90 cells (scaled to cover, centre-cropped), laid out as thumbnailGrid(duration). */
export function thumbnailArgs({ inputPath, outputPath, durationUs }: { inputPath: string; outputPath: string; durationUs: number }): string[] {
  const { columns, rows } = thumbnailGrid(durationUs);
  const cell = `scale=w=${THUMB_CELL_WIDTH}:h=${THUMB_CELL_HEIGHT}:force_original_aspect_ratio=increase,crop=w=${THUMB_CELL_WIDTH}:h=${THUMB_CELL_HEIGHT}`;
  const graph = checked(`fps=fps=1,${cell},tile=layout=${columns}x${rows}`);
  return ['-y', ...buildInputArgs(inputPath), '-an', '-sn', '-vf', graph, '-frames:v', '1', '-f', 'image2', outputPath];
}

/** Mono 8 kHz s16le PCM into a temp file; writePeaksFromPcm turns it into peaks. */
export function waveformArgs({ inputPath, pcmPath, durationUs, capBytes }: { inputPath: string; pcmPath: string; durationUs: number; capBytes?: number }): string[] {
  return ['-y', ...buildInputArgs(inputPath), '-vn', '-map', '0:a:0', '-ac', '1', '-ar', String(WAVEFORM_RATE_HZ), '-fs', String(capBytes ?? waveformPcmCap(durationUs)), '-f', 's16le', pcmPath];
}
