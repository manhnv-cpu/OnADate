// Pure ffmpeg argument builders (arrays only: no shell, no interpolation into a command string).
import { VFR_SETPTS_EXPR } from './fixture-specs.mjs';

const BASE = ['-y', '-hide_banner', '-loglevel', 'error'];
// bitexact + no metadata: no creation_time / encoder tag, so identical params give identical bytes.
const BITEXACT = ['-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1'];
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const SINE_1KHZ_MINUS_20DBFS = '0.1*sin(2*PI*1000*t)'; // peak 0.1 = -20 dBFS

const AUDIO_EXPR = {
  'music-7min.m4a': '0.1*(sin(2*PI*220*t)+sin(2*PI*277.18*t)+sin(2*PI*329.63*t))*(0.6+0.4*sin(2*PI*0.5*t))',
  'sine-1khz-10s.wav': SINE_1KHZ_MINUS_20DBFS,
  'audio-only-30s.m4a': '0.1*sin(2*PI*(440+220*mod(floor(t/2),2))*t)',
};
// Quoted aevalsrc expression list. Stereo = the expression twice: a mono source upmixed by -ac 2 loses 3 dB.
const exprMono = (e) => `exprs='${e}'`;
const exprStereo = (e) => `exprs='${e}|${e}'`;

const vfrChain = (vfr) => (vfr ? `settb=1/90000,setpts=${VFR_SETPTS_EXPR},` : '');
const vfrOutput = (vfr) => (vfr ? ['-fps_mode', 'vfr', '-enc_time_base', 'filter', '-video_track_timescale', '90000'] : []);

function videoEncode({ codec, bitrate, fps }) {
  const codecOpts = codec === 'hevc_videotoolbox' ? ['-tag:v', 'hvc1'] : ['-profile:v', 'high'];
  return ['-c:v', codec, '-b:v', bitrate, '-g', String(fps), '-allow_sw', '0', ...codecOpts, ...BT709];
}

const audioEncode = ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2'];

function codedVideoArgs(spec, out) {
  const { width, height, fps, seconds, audio, vfr, scaledFrom } = spec.params;
  const rawSize = scaledFrom ? scaledFrom : `${width}x${height}`;
  const vf = `${vfrChain(vfr)}scale=${width}:${height}:flags=bicubic:out_color_matrix=bt709:out_range=tv,format=yuv420p`;
  return [
    ...BASE, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', rawSize, '-framerate', String(fps), '-i', 'pipe:0',
    ...(audio ? ['-f', 'lavfi', '-i', `aevalsrc=${exprStereo(SINE_1KHZ_MINUS_20DBFS)}:s=48000:d=${seconds}`] : []),
    '-vf', vf, ...videoEncode(spec.params),
    ...(audio ? audioEncode : ['-an']),
    ...vfrOutput(vfr), ...BITEXACT, out,
  ];
}

function beepflashArgs(spec, out) {
  const { width, height, fps, seconds, vfr } = spec.params;
  const color = (c) => `color=c=${c}:s=${width}x${height}:r=${fps}:d=${seconds}`;
  const graph = `[0:v][1:v]overlay=enable='lt(mod(n,${fps * 10}),1)',${vfrChain(vfr)}format=yuv420p[v]`;
  return [
    ...BASE, '-f', 'lavfi', '-i', color('black'), '-f', 'lavfi', '-i', color('white'),
    '-f', 'lavfi', '-i', `sine=f=1000:sample_rate=48000:d=${seconds},volume=0:enable='gte(mod(t,10),0.1)',pan=stereo|c0=c0|c1=c0`,
    '-filter_complex', graph, '-map', '[v]', '-map', '2:a',
    ...videoEncode({ codec: 'h264_videotoolbox', bitrate: '2M', fps }), ...audioEncode,
    ...vfrOutput(vfr), ...BITEXACT, out,
  ];
}

function audioArgs(spec, out) {
  const { seconds, codec } = spec.params;
  const expr = AUDIO_EXPR[spec.name];
  if (!expr) throw new Error(`no audio expression for ${spec.name}`);
  const wav = codec === 'pcm_s16le';
  const exprs = wav ? exprMono(expr) : exprStereo(expr);
  const encode = wav ? ['-c:a', 'pcm_s16le', '-ac', '1'] : audioEncode;
  return [...BASE, '-f', 'lavfi', '-i', `aevalsrc=${exprs}:s=48000:d=${seconds}`, '-vn', ...encode, ...BITEXACT, out];
}

function silentVideoArgs(spec, out) {
  const { width, height, fps, seconds } = spec.params;
  return [
    ...BASE, '-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=${fps}:d=${seconds}`,
    '-vf', 'format=yuv420p', ...videoEncode(spec.params), '-an', ...BITEXACT, out,
  ];
}

const BUILDERS = { 'coded-video': codedVideoArgs, beepflash: beepflashArgs, audio: audioArgs, 'silent-video': silentVideoArgs };

/** ffmpeg arguments (without the binary) that produce `spec` at `outPath`. */
export function buildFixtureArgs(spec, outPath) {
  const build = BUILDERS[spec.kind];
  if (!build) throw new Error(`unknown fixture kind "${spec.kind}" (no ffmpeg command)`);
  return build(spec, outPath);
}
