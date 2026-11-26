// Measures audio/video offset of a beepflash clip (scripts/fixtures: a white flash frame and a 100 ms beep every 10 s, both
// starting at t=0). Decodes tiny gray frames and mono PCM through the vendored ffmpeg and returns, per event, beep time - flash time.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { VENDOR_BIN, ffprobeJson } from './media-harness';

const ffmpeg = (args: string[]): Buffer => execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', ...args], { maxBuffer: 256 * 1024 * 1024 });
const startOf = (file: string, type: 'video' | 'audio'): number => {
  const s = ffprobeJson(file, 'stream=codec_type,start_time').streams.find((x) => x.codec_type === type);
  return Number(s?.start_time ?? 0);
};

export function flashTimesSeconds(file: string, fps: number): number[] {
  const raw = ffmpeg(['-i', file, '-an', '-vf', 'scale=w=16:h=9,format=pix_fmts=gray', '-f', 'rawvideo', '-']);
  const times: number[] = [];
  const start = startOf(file, 'video');
  for (let i = 0; i * 144 + 144 <= raw.length; i++) {
    let sum = 0;
    for (let j = 0; j < 144; j++) sum += raw[i * 144 + j] ?? 0;
    if (sum / 144 > 200) times.push(start + i / fps);
  }
  return times;
}

export function beepTimesSeconds(file: string): number[] {
  const rate = 8000;
  const raw = ffmpeg(['-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', '-']);
  const window = rate / 100; // 10 ms
  const times: number[] = [];
  let lastOnset = -10;
  const start = startOf(file, 'audio');
  for (let w = 0; (w + 1) * window * 2 <= raw.length; w++) {
    let peak = 0;
    for (let s = 0; s < window; s++) peak = Math.max(peak, Math.abs(raw.readInt16LE((w * window + s) * 2)));
    const t = start + w / 100;
    if (peak > 3000 && t - lastOnset > 1) {
      times.push(t);
      lastOnset = t;
    }
  }
  return times;
}
