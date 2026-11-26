// Waveform = one byte per 10 ms: the largest |sample| of the window, scaled 0..255. Computed from the mono 8 kHz s16le PCM
// ffmpeg decodes into a temp file (waveformArgs), streamed so a 60-minute file never sits in memory.
import { createReadStream } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { SAMPLES_PER_PEAK } from './derived-jobs';

export function createPeakAccumulator() {
  const peaks: number[] = [];
  let windowMax = 0;
  let inWindow = 0;
  let odd: number | null = null; // low byte of a sample split across two chunks
  const pushSample = (sample: number): void => {
    windowMax = Math.max(windowMax, Math.abs(sample));
    inWindow += 1;
    if (inWindow === SAMPLES_PER_PEAK) {
      peaks.push(Math.min(255, Math.round((windowMax * 255) / 32768)));
      windowMax = 0;
      inWindow = 0;
    }
  };
  return {
    push(chunk: Uint8Array): void {
      let i = 0;
      if (odd !== null && chunk.length > 0) {
        pushSample(((odd | ((chunk[0] ?? 0) << 8)) << 16) >> 16);
        odd = null;
        i = 1;
      }
      for (; i + 1 < chunk.length; i += 2) pushSample((((chunk[i] ?? 0) | ((chunk[i + 1] ?? 0) << 8)) << 16) >> 16);
      if (i < chunk.length) odd = chunk[i] ?? 0;
    },
    finish(): Uint8Array {
      if (inWindow > 0) peaks.push(Math.min(255, Math.round((windowMax * 255) / 32768)));
      windowMax = 0;
      inWindow = 0;
      return Uint8Array.from(peaks);
    },
  };
}

/** Reads `pcmPath`, writes the peaks to `outPath` (via a sibling temp name, then rename) and returns outPath. */
export async function writePeaksFromPcm(pcmPath: string, outPath: string): Promise<string> {
  const acc = createPeakAccumulator();
  for await (const chunk of createReadStream(pcmPath)) acc.push(chunk as Buffer);
  const tmp = `${outPath}.part`;
  await writeFile(tmp, acc.finish());
  await rename(tmp, outPath);
  return outPath;
}
