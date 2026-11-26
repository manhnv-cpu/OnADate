// Self-checks on generated fixtures: everything is re-read with the same LGPL ffprobe/ffmpeg.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { decodeFrameCode } from './frame-code.mjs';
import { checkBeepAudio } from './fixture-audio-check.mjs';
import { run } from './fixture-ffmpeg.mjs';

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file).on('data', (c) => hash.update(c)).on('error', reject).on('end', () => resolve(hash.digest('hex')));
  });
}

export async function probe(ffprobe, file) {
  const { stdout } = await run(ffprobe, ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate:format=duration', '-of', 'json', file]);
  return JSON.parse(stdout);
}

/** sha256 of the decoded stream ('v' raw frames, 'a' pcm) via the hash muxer: pixel/sample level determinism. */
export async function decodedHash(ffmpeg, file, stream) {
  const { stdout } = await run(ffmpeg, ['-v', 'error', '-i', file, '-map', `0:${stream}:0`, '-fps_mode', 'passthrough', '-f', 'hash', '-hash', 'sha256', '-']);
  const m = stdout.match(/SHA256=([0-9a-f]{64})/);
  if (!m) throw new Error(`no SHA256 in hash muxer output for ${file}`);
  return m[1];
}

/** Calls cb(frameIndex, grayPlane) for every decoded frame scaled to w x h (8-bit gray). Returns the frame count. */
export async function forEachGrayFrame(ffmpeg, file, w, h, cb) {
  const size = w * h;
  let pending = Buffer.alloc(0);
  let index = 0;
  await run(ffmpeg, ['-v', 'error', '-i', file, '-map', '0:v:0', '-fps_mode', 'passthrough',
    '-vf', `scale=${w}:${h}:flags=bilinear,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], {
    onStdout(chunk) {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      while (pending.length >= size) {
        cb(index, pending.subarray(0, size));
        index += 1;
        pending = pending.subarray(size);
      }
    },
  });
  return index;
}

const stream = (info, type) => (info.streams ?? []).find((s) => s.codec_type === type);
const ratio = (r) => { const [a, b] = String(r).split('/').map(Number); return b ? a / b : NaN; };

async function checkCodedFrames(ffmpeg, file, { fps, seconds }) {
  const expected = fps * seconds;
  let bad = null;
  const count = await forEachGrayFrame(ffmpeg, file, 1280, 720, (i, gray) => {
    if (bad === null && decodeFrameCode(gray, 1280, 720) !== i) bad = `frame ${i} decodes to ${decodeFrameCode(gray, 1280, 720)}`;
  });
  if (bad) throw new Error(bad);
  if (count !== expected) throw new Error(`${count} frames, expected ${expected}`);
}

async function checkFlashFrames(ffmpeg, file, { fps, seconds }) {
  const flashes = [];
  const count = await forEachGrayFrame(ffmpeg, file, 16, 9, (i, gray) => {
    if (gray.reduce((s, v) => s + v, 0) / gray.length > 200) flashes.push(i);
  });
  const expected = Array.from({ length: Math.ceil(seconds / 10) }, (_, k) => k * fps * 10);
  if (count !== fps * seconds) throw new Error(`${count} frames, expected ${fps * seconds}`);
  if (flashes.join() !== expected.join()) throw new Error(`flash frames ${flashes.slice(0, 5)}... expected ${expected.slice(0, 5)}...`);
}

/**
 * A -20 dBFS peak sine has RMS -23.01 dBFS. RMS (volumedetect mean_volume) is checked rather than the peak because AAC
 * overshoots the peak by ~1 dB. Regression guard for the mono->stereo upmix that cost 3 dB.
 */
async function checkSineLevel(ffmpeg, file) {
  const { stderr } = await run(ffmpeg, ['-hide_banner', '-v', 'info', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
  const m = stderr.match(/mean_volume: (-?[0-9.]+) dB/);
  if (!m || Math.abs(Number(m[1]) + 23.01) > 0.4) throw new Error(`sine RMS ${m ? m[1] : 'unknown'} dB, expected -23 dBFS (-20 dBFS peak)`);
}

function checkVideoStream(info, spec) {
  const v = stream(info, 'video');
  const { width, height, codec, vfr } = spec.params;
  const want = codec === 'hevc_videotoolbox' ? 'hevc' : 'h264';
  if (!v || v.codec_name !== want || v.width !== width || v.height !== height) throw new Error(`unexpected video stream ${JSON.stringify(v)}`);
  const isVfr = v.r_frame_rate !== v.avg_frame_rate && Math.abs(ratio(v.r_frame_rate) - ratio(v.avg_frame_rate)) > 1e-6;
  if (Boolean(vfr) !== isVfr) throw new Error(`vfr expected ${Boolean(vfr)} but r_frame_rate=${v.r_frame_rate} avg_frame_rate=${v.avg_frame_rate}`);
}

/** Throws when the fixture does not match its spec. Returns a short human string of what was verified. */
export async function verifyFixture(spec, file, { ffmpeg, ffprobe }) {
  if (spec.kind === 'corrupt' || spec.kind === 'not-media') {
    const outcome = await probe(ffprobe, file).then(() => 'parsed', () => 'rejected');
    if (outcome !== 'rejected') throw new Error('ffprobe accepted a file that must be unreadable');
    return 'ffprobe rejects the file';
  }
  const info = await probe(ffprobe, file);
  const duration = Number(info.format?.duration);
  if (!(Math.abs(duration - spec.params.seconds) < 0.5)) throw new Error(`duration ${duration}s, expected ~${spec.params.seconds}s`);
  if (spec.kind === 'audio') {
    if (!stream(info, 'audio') || stream(info, 'video')) throw new Error('audio fixture must have exactly an audio stream');
    if (spec.name.startsWith('sine-')) await checkSineLevel(ffmpeg, file);
    return `audio stream ok, duration ${duration.toFixed(2)}s`;
  }
  checkVideoStream(info, spec);
  if (spec.kind === 'coded-video') {
    await checkCodedFrames(ffmpeg, file, spec.params);
    if (spec.params.audio) await checkSineLevel(ffmpeg, file);
  }
  if (spec.kind === 'beepflash') {
    await checkFlashFrames(ffmpeg, file, spec.params);
    await checkBeepAudio(ffmpeg, file, spec.params.seconds);
  }
  const hasAudio = Boolean(stream(info, 'audio'));
  if (spec.kind === 'beepflash' && !hasAudio) throw new Error('beepflash needs an audio stream');
  if (spec.kind === 'silent-video' && hasAudio) throw new Error('silent video has an audio stream');
  return `${spec.kind} ok${spec.kind === 'beepflash' ? ' (flash frames + beep audio)' : ''}, duration ${duration.toFixed(2)}s${spec.params.vfr ? ', VFR confirmed' : ''}`;
}
