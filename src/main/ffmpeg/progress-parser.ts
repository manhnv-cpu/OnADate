// Parser of `-progress pipe:1` (key=value lines, one block per report, each block ends with `progress=continue|end`).
// Stateless: the caller keeps `carry` between chunks. `carry` is everything after the last complete block, so a block
// that arrives split over several chunks is still reported once.
export interface ProgressUpdate {
  outTimeUs: number;
  speed?: number;
  done: boolean;
}

const MAX_CARRY = 8192; // a block is ~12 short lines; more than this means stdout is not a progress stream

function parseUs(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; // "N/A" and old ffmpeg's negative sentinel -> 0
}

function parseSpeed(value: string): number | undefined {
  const n = Number.parseFloat(value); // "2.5x" -> 2.5, "N/A" -> NaN
  return Number.isFinite(n) ? n : undefined;
}

export function parseProgressChunk(chunk: string, carry: string): { updates: ProgressUpdate[]; carry: string } {
  const text = carry + chunk;
  const endOfLastLine = text.lastIndexOf('\n');
  if (endOfLastLine < 0) return { updates: [], carry: text.slice(-MAX_CARRY) };
  const updates: ProgressUpdate[] = [];
  let blockStart = 0;
  let outTimeUs = 0;
  let speed: number | undefined;
  let lineStart = 0;
  while (lineStart <= endOfLastLine) {
    const lineEnd = text.indexOf('\n', lineStart);
    const line = text.slice(lineStart, lineEnd).trim();
    lineStart = lineEnd + 1;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq);
    const value = line.slice(eq + 1);
    if (key === 'out_time_us') outTimeUs = parseUs(value);
    else if (key === 'speed') speed = parseSpeed(value);
    else if (key === 'progress') {
      updates.push({ outTimeUs, ...(speed === undefined ? {} : { speed }), done: value === 'end' });
      outTimeUs = 0;
      speed = undefined;
      blockStart = lineStart;
    }
  }
  return { updates, carry: text.slice(blockStart).slice(-MAX_CARRY) };
}
