// ffprobe `-print_format json -show_format -show_streams` -> MediaProbe. Pure. Everything in the JSON is attacker-controlled
// (it comes from the media file), so every field is checked before use. Pictures (T-111) go to image-probe.ts.
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { MediaAsset, MediaProbe } from '@shared/project/project-types';
import { parseImageProbe } from './image-probe';
import type { ImageCodec } from './image-probe';

export type ProbedMedia = { kind: MediaAsset['kind']; probe: MediaProbe };
type Rec = Record<string, unknown>;

const rec = (v: unknown): Rec | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : undefined);
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
};
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : undefined);

function fraction(v: unknown): { num: number; den: number } | undefined {
  const m = typeof v === 'string' ? /^(\d{1,9})\/(\d{1,9})$/.exec(v) : null;
  if (!m) return undefined;
  const n = Number(m[1]);
  const d = Number(m[2]);
  return n > 0 && d > 0 ? { num: n, den: d } : undefined;
}

/** Display Matrix rotation is counter-clockwise degrees to apply when showing (-90 => the clip must be turned 90 clockwise). */
function rotationOf(video: Rec): 0 | 90 | 180 | 270 {
  const sideData = Array.isArray(video.side_data_list) ? video.side_data_list : [];
  const matrix = sideData.map(rec).find((s) => s?.side_data_type === 'Display Matrix');
  const raw = num(matrix?.rotation) ?? num(rec(video.tags)?.rotate) ?? 0;
  const normalised = (((-raw % 360) + 360) % 360) / 90;
  return ((Math.round(normalised) % 4) * 90) as 0 | 90 | 180 | 270;
}

/** Longest source accepted (audit S-03): a tiny file can declare any duration, and jobs are sized from it. */
export const MAX_SOURCE_DURATION_SECONDS = 24 * 3600;

const unsupported = (): Result<never> => fail('MEDIA_UNSUPPORTED', 'This file has no video or audio that BETO can use', { reason: 'invalid-data' });
const unreadable = (): Result<never> => fail('MEDIA_PROBE_FAILED', 'This file could not be read as media', { reason: 'invalid-data' });

/** `mode`: 'media' for audio/video (mov, mp3, aac, wav demuxers), or the codec a picture's extension promises (image2). */
export function parseProbeJson(json: unknown, mode: 'media' | ImageCodec = 'media'): Result<ProbedMedia> {
  if (mode !== 'media') return parseImageProbe(json, mode);
  const root = rec(json);
  if (!root) return unreadable();
  const streams = (Array.isArray(root.streams) ? root.streams : []).map(rec).filter((s): s is Rec => s !== undefined);
  const isCoverArt = (s: Rec): boolean => num(rec(s.disposition)?.attached_pic) === 1;
  const video = streams.find((s) => s.codec_type === 'video' && !isCoverArt(s));
  const audio = streams.find((s) => s.codec_type === 'audio');
  if (!video && !audio) return unsupported();

  const seconds = num(rec(root.format)?.duration) ?? Math.max(0, ...streams.map((s) => num(s.duration) ?? 0));
  if (!(seconds > 0)) return unreadable();
  if (seconds > MAX_SOURCE_DURATION_SECONDS) return unsupported();
  const probe: MediaProbe = { durationUs: Math.round(seconds * 1_000_000), isVfr: false, rotation: 0, hasAudio: audio !== undefined };

  if (video) {
    const width = num(video.width);
    const height = num(video.height);
    if (!width || !height || width < 1 || height < 1) return unsupported();
    const r = fraction(video.r_frame_rate);
    const avg = fraction(video.avg_frame_rate);
    const fps = avg ?? r;
    Object.assign(probe, { width, height, rotation: rotationOf(video) });
    if (fps) Object.assign(probe, { fpsNum: fps.num, fpsDen: fps.den });
    if (r && avg) probe.isVfr = Math.abs(r.num / r.den - avg.num / avg.den) / (avg.num / avg.den) > 0.01;
    const codec = str(video.codec_name);
    if (codec) probe.videoCodec = codec;
  }
  if (audio) {
    const codec = str(audio.codec_name);
    const rate = num(audio.sample_rate);
    const channels = num(audio.channels);
    if (codec) probe.audioCodec = codec;
    if (rate) probe.sampleRate = rate;
    if (channels) probe.channels = channels;
  }
  return ok({ kind: video ? 'video' : 'audio', probe });
}
