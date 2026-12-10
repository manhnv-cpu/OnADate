// Frame extraction and SSIM for the golden harness. Plain Node + the vendored ffmpeg: no Playwright, so unit and integration tests can use it.
// It lives in tests/golden (not tests/support) because it needs Node types and tsconfig.web.json includes tests/support.
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { frameToUs, usToFfmpegTime, usToFrame } from '../../src/shared/time';
import type { Fps } from '../../src/shared/time';

const run = promisify(execFile);
const FFMPEG = resolve(__dirname, '../../vendor/ffmpeg/bin/ffmpeg');
const FFPROBE = resolve(__dirname, '../../vendor/ffmpeg/bin/ffprobe');
const MAX_STDERR = 1 << 22;

/** Runs a vendored binary; a failure carries the tail of its stderr (the path of the bad input is in there). */
async function exec(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  try {
    return await run(bin, args, { maxBuffer: MAX_STDERR });
  } catch (err) {
    const stderr = typeof (err as { stderr?: unknown }).stderr === 'string' ? (err as { stderr: string }).stderr : String(err);
    throw new Error(`${bin.split('/').pop()} failed: ${stderr.slice(-400)}`, { cause: err });
  }
}

const SSIM_ALL = /All:(\d+(?:\.\d+)?)/;

/** The number after "All:" in the summary line of ffmpeg's `ssim` filter (stderr). Throws when the line is missing, so a crashed ffmpeg is never read as a score. */
export function parseSsimAll(stderr: string): number {
  const match = SSIM_ALL.exec(stderr);
  if (!match?.[1]) throw new Error(`ssim output has no "All:" value: ${stderr.slice(-300)}`);
  return Number(match[1]);
}

/**
 * `count` frame starts `frameToUs(k, fps)`, spread evenly over the frames of a clip of `durationUs`, never the first (0) nor the last one:
 * the first has no neighbour to detect a shift against and the last may be cut short by the container.
 */
export function evenSampleTimesUs(durationUs: number, count: number, fps: Fps): number[] {
  const frames = usToFrame(durationUs, fps);
  const first = 1;
  const last = frames - 2;
  const available = last - first + 1;
  if (!Number.isInteger(count) || count < 1 || count > available) throw new RangeError(`cannot take ${count} samples from ${available} interior frames`);
  if (count === 1) return [frameToUs(Math.floor((first + last) / 2), fps)];
  return Array.from({ length: count }, (_, i) => frameToUs(first + Math.round((i * (last - first)) / (count - 1)), fps));
}

/**
 * Writes the frame that STARTS at `tUs` to `outPng`. `-ss` goes before `-i` at `tUs - 1 ms`: the spike (E3) proved this lands on the same
 * bytes as picking frame k by index (20/20); exactly on the frame start, rounding of the pts could land one frame early.
 * `tUs` must be a frame start of `fps` (`frameToUs(k, fps)`): anything else is a bug in the caller, not a frame to guess.
 */
export async function extractFrame(videoPath: string, tUs: number, fps: Fps, outPng: string): Promise<void> {
  if (frameToUs(usToFrame(tUs, fps), fps) !== tUs) throw new RangeError(`${tUs} us is not a frame start at ${fps} fps`);
  const seekUs = Math.max(0, tUs - 1000);
  await exec(FFMPEG, ['-v', 'error', '-nostdin', '-ss', usToFfmpegTime(seekUs), '-i', videoPath, '-an', '-frames:v', '1', '-y', outPng]);
}

/** SSIM `All:` of two images of the same size (ffmpeg `ssim`, whole-frame, the metric of ACCEPTANCE_CRITERIA). */
export async function ssimOf(pngA: string, pngB: string): Promise<number> {
  const { stderr } = await exec(FFMPEG, ['-hide_banner', '-nostdin', '-i', pngA, '-i', pngB, '-lavfi', 'ssim', '-f', 'null', '-']);
  return parseSsimAll(stderr);
}

/** Container duration in whole microseconds. */
export async function probeDurationUs(videoPath: string): Promise<number> {
  const { stdout } = await exec(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', videoPath]);
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`ffprobe returned no duration for ${videoPath}: "${stdout.trim()}"`);
  return Math.round(seconds * 1_000_000);
}
