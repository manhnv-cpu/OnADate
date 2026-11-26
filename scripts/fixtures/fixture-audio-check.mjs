// Beep audio self-check for the beepflash fixtures (AC-024, AC-037): a 100 ms beep at the start of every 10 s.
import { run } from './fixture-ffmpeg.mjs';

const BEEP_SECONDS = 0.1;
const PERIOD_SECONDS = 10;
const TOLERANCE_SECONDS = 0.06; // AAC priming/decoder delay measured at <= 0.02 s

/** silencedetect log lines -> {starts[], ends[]} in seconds. */
export function parseSilenceEvents(stderr) {
  const all = (re) => [...stderr.matchAll(re)].map((m) => Number(m[1]));
  return { starts: all(/silence_start: (-?[0-9.]+)/g), ends: all(/silence_end: (-?[0-9.]+)/g) };
}

/** Throws unless the events are exactly one beep per 10 s: silence starts at 10k+0.1 s, ends at 10(k+1) s. */
export function checkBeepPattern({ starts, ends }, seconds) {
  const beeps = Math.ceil(seconds / PERIOD_SECONDS);
  if (starts.length !== beeps) throw new Error(`expected ${beeps} beeps (one silence_start each), got ${starts.length}`);
  if (ends.length !== beeps - 1 && ends.length !== beeps) throw new Error(`expected ${beeps - 1} or ${beeps} silence_end events, got ${ends.length}`);
  starts.forEach((t, k) => {
    const want = k * PERIOD_SECONDS + BEEP_SECONDS;
    if (Math.abs(t - want) > TOLERANCE_SECONDS) throw new Error(`silence_start[${k}] = ${t}, expected ~${want}`);
  });
  ends.forEach((t, k) => {
    const want = (k + 1) * PERIOD_SECONDS;
    if (Math.abs(t - want) > TOLERANCE_SECONDS) throw new Error(`silence_end[${k}] = ${t}, expected ~${want}`);
  });
}

export async function checkBeepAudio(ffmpeg, file, seconds) {
  const { stderr } = await run(ffmpeg, ['-hide_banner', '-v', 'info', '-i', file, '-vn', '-af', 'silencedetect=n=-50dB:d=1', '-f', 'null', '-'], { fullStderr: true });
  checkBeepPattern(parseSilenceEvents(stderr), seconds);
}
