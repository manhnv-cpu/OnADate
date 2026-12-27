// Colour probe for the image golden: the mean RGB of a small square of a PNG, by ffmpeg. SSIM alone cannot tell a picture turned the wrong
// way on BOTH sides (preview and export share the chain), so the EXIF case reads where a red marker really is.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pngSize } from './text-subtitle-pixels';

const FFMPEG = resolve(__dirname, '../../vendor/ffmpeg/bin/ffmpeg');
export type Rgb = [number, number, number];

/** Mean colour of the `size` x `size` px square centred on (`px`, `py`) (pixels of the picture). */
export function meanRgbAt(png: string, px: number, py: number, size = 9): Rgb {
  const { width, height } = pngSize(png);
  const x = Math.min(width - size, Math.max(0, Math.round(px - size / 2)));
  const y = Math.min(height - size, Math.max(0, Math.round(py - size / 2)));
  const rgb = execFileSync(FFMPEG, ['-v', 'error', '-i', png, '-vf', `crop=${size}:${size}:${x}:${y},scale=1:1:flags=area,format=rgb24`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1024 });
  return [rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0];
}

/** Strongly red: the 0xFF0000 marker survives H.264 and scaling well above these bounds, the grey 0x808080 body never reaches them. */
export const isRed = ([r, g, b]: Rgb): boolean => r > 170 && g < 80 && b < 80;
