// Measuring helpers of the audio integration tests. Level = PCM decoded by the real ffmpeg, RMS computed here (no astats/metadata);
// `volumedetect` is used only where the AC names it (AC-023). It is in tests/integration/ because it needs node:child_process.
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ffprobeJson, VENDOR_BIN } from '../media/media-harness';

const RATE = 48_000;

/** The whole audio of `file` as 48 kHz stereo s16le, left and right interleaved. A mono file is spread over both at -3 dB. */
export function decodePcmS16Stereo(file: string): Int16Array {
  const raw = execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-i', file, '-vn', '-ac', '2', '-ar', String(RATE), '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
  const copy = new Uint8Array(raw); // own, aligned buffer: Int16Array needs an even byte offset
  return new Int16Array(copy.buffer, 0, copy.length >> 1);
}

/** RMS in dBFS of the LEFT channel in [fromS, toS). -Infinity for digital silence; RangeError for an empty window or one past the end. */
export function rmsDbfs(pcm: Int16Array, fromS: number, toS: number): number {
  const first = Math.round(fromS * RATE);
  const last = Math.round(toS * RATE);
  if (!(last > first) || first < 0 || last * 2 > pcm.length) throw new RangeError(`window ${fromS}..${toS} s is empty or outside the ${pcm.length / 2 / RATE} s of audio`);
  let sum = 0;
  for (let i = first; i < last; i++) {
    const v = (pcm[2 * i] ?? 0) / 32768;
    sum += v * v;
  }
  return 10 * Math.log10(sum / (last - first));
}

/** `mean_volume` (dB) from the stderr of `-af volumedetect`. */
export function parseMeanVolume(stderr: string): number {
  const m = /mean_volume:\s*(-?\d+(?:\.\d+)?|-inf)\s*dB/.exec(stderr);
  if (!m?.[1]) throw new Error('no mean_volume line in the volumedetect output');
  return m[1] === '-inf' ? Number.NEGATIVE_INFINITY : Number(m[1]);
}

/** Mean level of all audio of `file`, by `volumedetect` (AC-023). */
export function meanVolumeDb(file: string): number {
  const r = spawnSync(join(VENDOR_BIN, 'ffmpeg'), ['-hide_banner', '-nostdin', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`volumedetect failed (status ${String(r.status)}): ${r.stderr.slice(-300)}`);
  return parseMeanVolume(r.stderr);
}

/** Stream durations in seconds, from ffprobe. Throws when `file` has no video or no audio stream. */
export function streamDurationsS(file: string): { video: number; audio: number } {
  const { streams } = ffprobeJson(file, 'stream=codec_type,duration');
  const of = (type: 'video' | 'audio'): number => {
    const s = streams.find((x) => x.codec_type === type);
    if (!s) throw new Error(`${file} has no ${type} stream`);
    return Number(s.duration);
  };
  return { video: of('video'), audio: of('audio') };
}
