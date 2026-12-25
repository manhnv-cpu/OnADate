// Image branch of the probe (T-111, FR-005). Pure: bytes and ffprobe JSON in, Result out. Everything comes from the user's file.
// Layers, outermost first (probe.ts): size cap on the file -> checkImageHeader on its first bytes (magic + declared size, so a
// decompression bomb never reaches a decoder) -> ffprobe with `-max_pixels` -> parseImageProbe (codec must match the extension,
// size cap again, EXIF orientation from the first frame's display matrix; spike branch A: ffmpeg applies it itself).
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import type { MediaProbe } from '@shared/project/project-types';

/** Decoders an image may reach: one per extension (image2 picks the decoder from the extension). */
export type ImageCodec = 'mjpeg' | 'png';
export const IMAGE_CODEC_BY_EXTENSION: Readonly<Record<string, ImageCodec>> = { jpg: 'mjpeg', jpeg: 'mjpeg', png: 'png' };
/** HEIC/HEIF: spike (b), this build cannot assemble tile grids (no `xstack`), so these are refused before any process starts. */
export const UNSUPPORTED_IMAGE_EXTENSIONS: readonly string[] = ['heic', 'heif'];
/** Owner decision Q4 (2026-12-15): at most 50 MP and 64 MiB per picture. */
export const IMAGE_MAX_PIXELS = 50_000_000;
export const IMAGE_MAX_BYTES = 64 * 1024 * 1024;
/** How much of the file checkImageHeader may look at: the JPEG size marker follows the APP segments (EXIF, ICC, XMP). */
export const IMAGE_HEAD_BYTES = 512 * 1024;

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : undefined);
const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

export const imageTooLarge = (): Result<never> => fail('MEDIA_UNSUPPORTED', 'This picture is too large (at most 50 megapixels and 64 MB)', { reason: 'image-too-large' });
const mismatch = (): Result<never> => fail('MEDIA_UNSUPPORTED', 'This picture is not in the format its file name says', { reason: 'image-codec-mismatch' });
const unreadable = (): Result<never> => fail('MEDIA_PROBE_FAILED', 'This file could not be read as a picture', { reason: 'invalid-data' });

const extensionOf = (path: string): string => {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') + 1 ? path.slice(dot + 1).toLowerCase() : '';
};
/** Codec the file name promises, or null when it is not a picture BETO imports. */
export const imageCodecOf = (path: string): ImageCodec | null => IMAGE_CODEC_BY_EXTENSION[extensionOf(path)] ?? null;
export const isUnsupportedImage = (path: string): boolean => UNSUPPORTED_IMAGE_EXTENSIONS.includes(extensionOf(path));

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isJpeg = (b: Buffer): boolean => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Buffer): boolean => b.length >= 8 && b.subarray(0, 8).equals(PNG_MAGIC);

/** SOF0-15 except DHT (C4), JPG (C8) and DAC (CC) carry the frame size. */
const isSof = (m: number): boolean => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

/** Walks the JPEG segments (no recursion, each step moves forward) until a SOF; null when none before SOS/EOI or the end. */
function jpegSize(b: Buffer): { width: number; height: number } | null {
  let pos = 2;
  for (let steps = 0; steps < 4096 && pos + 4 <= b.length; steps++) {
    if (b[pos] !== 0xff) return null;
    const marker = b[pos + 1] ?? 0;
    if (marker === 0xff) { pos += 1; continue; } // fill byte
    if (marker === 0xd9 || marker === 0xda) return null; // EOI / SOS: the picture data starts and no size was declared
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { pos += 2; continue; } // markers without a length
    const len = b.readUInt16BE(pos + 2);
    if (len < 2) return null;
    if (isSof(marker)) return pos + 9 <= b.length ? { height: b.readUInt16BE(pos + 5), width: b.readUInt16BE(pos + 7) } : null;
    pos += 2 + len;
  }
  return null;
}

function pngSize(b: Buffer): { width: number; height: number } | null {
  if (b.length < 24 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

/** The first bytes of the file must be the format its extension names and declare a size within IMAGE_MAX_PIXELS. */
export function checkImageHeader(head: Buffer, codec: ImageCodec): Result<{ width: number; height: number }> {
  const jpeg = isJpeg(head);
  const png = isPng(head);
  if (!jpeg && !png) return unreadable();
  if (jpeg !== (codec === 'mjpeg')) return mismatch();
  const size = jpeg ? jpegSize(head) : pngSize(head);
  if (!size || size.width < 1 || size.height < 1) return unreadable();
  return size.width * size.height > IMAGE_MAX_PIXELS ? imageTooLarge() : ok(size);
}

/** Display matrix of the first decoded frame: ffprobe's rotation (counter-clockwise) and whether the 2x2 part mirrors (negative determinant). */
function orientationOf(root: Rec): { rotation: MediaProbe['rotation']; mirrored: boolean } {
  const frames = Array.isArray(root.frames) ? root.frames : [];
  const sideData = rec(frames[0])?.side_data_list;
  const matrix = (Array.isArray(sideData) ? sideData : []).map(rec).find((s) => typeof s?.side_data_type === 'string' && /display ?matrix/i.test(s.side_data_type));
  const raw = int(matrix?.rotation) ?? 0;
  const rotation = (((Math.round((((-raw % 360) + 360) % 360) / 90) % 4) * 90) as MediaProbe['rotation']);
  const text = typeof matrix?.displaymatrix === 'string' && matrix.displaymatrix.length <= 512 ? matrix.displaymatrix : '';
  const rows = text.split('\n').map((l) => /^[0-9a-f]{8}:\s+(-?\d+)\s+(-?\d+)\s+-?\d+$/.exec(l.trim())).filter((m) => m !== null);
  const [a, b] = rows[0] ? [Number(rows[0][1]), Number(rows[0][2])] : [1, 0];
  const [c, d] = rows[1] ? [Number(rows[1][1]), Number(rows[1][2])] : [0, 1];
  return { rotation, mirrored: a * d - b * c < 0 };
}

/** ffprobe JSON of a picture opened through image2 -> an image asset's probe. The size is as displayed (after the EXIF turn). */
export function parseImageProbe(json: unknown, codec: ImageCodec): Result<{ kind: 'image'; probe: MediaProbe }> {
  const root = rec(json);
  const streams = (root && Array.isArray(root.streams) ? root.streams : []).map(rec);
  const video = streams.find((s) => s?.codec_type === 'video');
  if (!root || !video) return unreadable();
  if (video.codec_name !== codec) return mismatch();
  const width = int(video.width);
  const height = int(video.height);
  if (!width || !height || width < 1 || height < 1) return unreadable(); // includes a size ffprobe refused under -max_pixels
  if (width * height > IMAGE_MAX_PIXELS) return imageTooLarge();
  // The first picture must really decode, at the size the stream declares (audit S-02: a second SOF or a JPEG-LS SOF gives a 16x16
  // stream and no frame; the export's `-loop 1` would then retry the failing decode until the stall watchdog).
  const first = rec(Array.isArray(root.frames) ? root.frames[0] : undefined);
  if (int(first?.width) !== width || int(first?.height) !== height) return unreadable();
  const { rotation, mirrored } = orientationOf(root);
  const turned = rotation === 90 || rotation === 270;
  const probe: MediaProbe = { durationUs: IMAGE_SOURCE_DURATION_US, width: turned ? height : width, height: turned ? width : height, isVfr: false, rotation, hasAudio: false, videoCodec: codec };
  if (mirrored) probe.mirrored = true;
  return ok({ kind: 'image', probe });
}
