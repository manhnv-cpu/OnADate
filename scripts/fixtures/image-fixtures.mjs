// Still-image fixtures (T-111, FR-005): JPEG/PNG pictures drawn by ffmpeg source filters, plus an EXIF Orientation tag injected
// into the JPEG bytes (the LGPL build writes no EXIF). Arrays only: no shell, no interpolation into a command string.
import { readFileSync, writeFileSync } from 'node:fs';
import { run } from './fixture-ffmpeg.mjs';

const BASE = ['-y', '-hide_banner', '-loglevel', 'error'];
const BITEXACT = ['-fflags', '+bitexact', '-flags:v', '+bitexact', '-map_metadata', '-1'];
const GREY = '0x808080';
const MARKER = 400; // red square, px
const CENTRE = 800; // grey square in the middle of the testsrc2 pictures, px
const NOT_IMAGE_TEXT = 'BETO fixture: this file has a .jpg extension but is plain text, not a picture.\n';

/** Returns `jpeg` with an APP1 "Exif" segment (big-endian TIFF, IFD0 = one Orientation entry) right after SOI. */
export function injectExifOrientation(jpeg, orientation) {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('not a JPEG (no SOI marker)');
  if (!Number.isInteger(orientation) || orientation < 1 || orientation > 8) throw new Error(`EXIF orientation must be 1..8, got ${orientation}`);
  const tiff = Buffer.alloc(26);
  tiff.write('MM\0*', 0, 'latin1');
  tiff.writeUInt32BE(8, 4); // IFD0 offset
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14); // count
  tiff.writeUInt16BE(orientation, 18); // value, left-justified in the 4-byte field
  // bytes 22..25: next IFD offset 0
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)]);
}

/** `jpeg` with a copy of its first SOF0 inserted right after it, under `marker` and with `width` x `height` (audit T-111 S-02 fixtures). */
export function addSecondSof(jpeg, { marker, width, height }) {
  let pos = 2;
  while (pos + 4 <= jpeg.length && jpeg[pos] === 0xff && jpeg[pos + 1] !== 0xda) {
    const end = pos + 2 + jpeg.readUInt16BE(pos + 2);
    if (jpeg[pos + 1] === 0xc0) {
      const copy = Buffer.from(jpeg.subarray(pos, end));
      copy[1] = marker;
      copy.writeUInt16BE(height, 5);
      copy.writeUInt16BE(width, 7);
      return Buffer.concat([jpeg.subarray(0, end), copy, jpeg.subarray(end)]);
    }
    pos = end;
  }
  throw new Error('no SOF0 before the scan');
}

/** The picture as a filtergraph of source filters ending in [v]. For EXIF 6 the marker sits where the turn puts it in the displayed top-left. */
function graphOf({ width, height, content, codec, orientation }) {
  const size = `s=${width}x${height}:d=1`;
  if (codec === 'png') return `color=c=0x00ff0080:${size},format=pix_fmts=rgba[v]`;
  if (content.startsWith('testsrc2')) {
    return `testsrc2=${size}[bg];color=c=${GREY}:s=${CENTRE}x${CENTRE}:d=1[c];[bg][c]overlay=x=${(width - CENTRE) / 2}:y=${(height - CENTRE) / 2}[v]`;
  }
  if (content.includes('red marker')) {
    if (orientation !== 6) throw new Error(`marker position is only defined for orientation 6 (got ${orientation})`);
    return `color=c=${GREY}:${size}[bg];color=c=red:s=${MARKER}x${MARKER}:d=1[m];[bg][m]overlay=x=0:y=${height - MARKER}[v]`;
  }
  return `color=c=${GREY}:${size}[v]`;
}

/** ffmpeg arguments (without the binary) that draw `spec`'s picture into `outPath` (EXIF is added afterwards). */
export function buildImageArgs(spec, outPath) {
  const { codec } = spec.params;
  const encode = codec === 'png' ? ['-c:v', 'png', '-pix_fmt', 'rgba'] : ['-c:v', 'mjpeg', '-q:v', '3'];
  // -update 1: the image2 muxer writes the name as given; without it `img-a%03d.jpg` would be expanded to img-a001.jpg
  return [...BASE, '-filter_complex', graphOf(spec.params), '-map', '[v]', ...encode, ...BITEXACT, '-frames:v', '1', '-update', '1', outPath];
}

export async function buildImageFixture(spec, file, bins) {
  if (spec.kind === 'not-image') return void writeFileSync(file, NOT_IMAGE_TEXT);
  await run(bins.ffmpeg, buildImageArgs(spec, file), { timeoutMs: 5 * 60 * 1000 });
  if (spec.params.orientation !== 1) writeFileSync(file, injectExifOrientation(readFileSync(file), spec.params.orientation));
  if (spec.params.secondSof) writeFileSync(file, addSecondSof(readFileSync(file), spec.params.secondSof));
}

// Every read goes through `-pattern_type none` + the image2 whitelist, as the app does (the trap file name holds %03d).
const INPUT = ['-pattern_type', 'none', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'image2'];

async function pixelRgb(ffmpeg, file, x, y) {
  const chunks = [];
  await run(ffmpeg, ['-v', 'error', ...INPUT, '-i', file, '-vf', `crop=w=16:h=16:x=${x}:y=${y},scale=w=1:h=1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { onStdout: (c) => chunks.push(c) });
  return [...Buffer.concat(chunks).subarray(0, 3)];
}

/** Throws when the file does not match its spec. Returns a short human string of what was verified. */
export async function verifyImageFixture(spec, file, { ffmpeg, ffprobe }) {
  const probed = await run(ffprobe, ['-v', 'error', ...INPUT, '-show_frames', '-read_intervals', '%+#1', '-show_entries', 'stream=codec_name,width,height:frame_side_data=rotation', '-of', 'json', file]).then((r) => JSON.parse(r.stdout), () => null);
  const stream = probed?.streams?.[0];
  if (spec.kind === 'not-image') {
    if (stream && stream.width > 0) throw new Error('ffprobe read a picture from a file that must be unreadable');
    return 'ffprobe finds no picture';
  }
  const { width, height, codec, orientation, displayed } = spec.params;
  if (stream?.codec_name !== codec || stream.width !== width || stream.height !== height) throw new Error(`unexpected image stream ${JSON.stringify(stream)}`);
  if (spec.params.secondSof) {
    if ((probed.frames ?? []).length !== 0) throw new Error('a picture with a second SOF must not decode');
    return `mjpeg ${width}x${height}, second SOF ${spec.params.secondSof.marker.toString(16)}: no decoded frame`;
  }
  const rotation = probed.frames?.[0]?.side_data_list?.find((d) => 'rotation' in d)?.rotation ?? 0;
  if (orientation === 6 && rotation !== -90) throw new Error(`EXIF 6 should probe as rotation -90, got ${rotation}`);
  if (orientation === 6) {
    const [r, g, b] = await pixelRgb(ffmpeg, file, 8, 8);
    const [r2] = await pixelRgb(ffmpeg, file, displayed.width - 24, 8);
    if (!(r > 200 && g < 60 && b < 60) || r2 > 200) throw new Error(`displayed top-left should be red and top-right not, got ${[r, g, b]} / ${r2}`);
  }
  return `${codec} ${width}x${height}${orientation === 6 ? ', EXIF 6 shown 3000x4000 with the red marker top-left' : ''}`;
}
