// extractFrame / ssimOf / probeDurationUs against the real vendored ffmpeg and a real coded fixture (frame n paints code n).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { extractFrame, probeDurationUs, ssimOf } from '../../golden/golden-frames';
import { frameToUs } from '../../../src/shared/time';

const FF = resolve(__dirname, '../../../vendor/ffmpeg/bin/ffmpeg');
const CODED = resolve(__dirname, '../../fixtures/media/generated/coded-1080p30-h264-10s.mp4');
const md5 = (file: string): string => createHash('md5').update(readFileSync(file)).digest('hex');

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-frames-it-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Frame k by index. The vendored ffmpeg has no `select` filter, so `trim=start_frame` plays its part (same frame-by-count semantics). */
function frameByIndex(video: string, k: number, out: string): void {
  execFileSync(FF, ['-v', 'error', '-nostdin', '-i', video, '-an', '-vf', `trim=start_frame=${k}:end_frame=${k + 1}`, '-frames:v', '1', '-y', out]);
}

describe('golden frames with real ffmpeg', () => {
  it.each([1, 150, 298])('test_golden_extractFrame_seek_frame_equals_select_by_index_bytes_k%i', async (k) => {
    // Arrange
    const seeked = join(dir, 'seek.png');
    const indexed = join(dir, 'index.png');
    // Act
    await extractFrame(CODED, frameToUs(k, 30), 30, seeked);
    frameByIndex(CODED, k, indexed);
    // Assert: same bytes, so the seek landed on exactly frame k
    expect(md5(seeked)).toBe(md5(indexed));
  });

  it('test_golden_extractFrame_off_grid_time_throws_and_writes_nothing', async () => {
    // Arrange: 1 ms after a frame start is not a frame start
    const out = join(dir, 'off.png');
    // Act + Assert
    await expect(extractFrame(CODED, frameToUs(5, 30) + 1000, 30, out)).rejects.toThrow(RangeError);
    expect(() => readFileSync(out)).toThrow();
  });

  it('test_golden_extractFrame_missing_video_rejects_with_ffmpeg_message', async () => {
    // Arrange + Act + Assert
    await expect(extractFrame(join(dir, 'nope.mp4'), frameToUs(5, 30), 30, join(dir, 'o.png'))).rejects.toThrow(/nope\.mp4/);
  });

  it('test_golden_ssimOf_same_png_twice_equals_1', async () => {
    // Arrange
    const png = join(dir, 'a.png');
    await extractFrame(CODED, frameToUs(150, 30), 30, png);
    // Act
    const ssim = await ssimOf(png, png);
    // Assert
    expect(ssim).toBe(1);
  });

  it('test_golden_ssimOf_neighbor_frames_below_1', async () => {
    // Arrange: frames 150 and 151 paint different codes
    const a = join(dir, 'a.png');
    const b = join(dir, 'b.png');
    await extractFrame(CODED, frameToUs(150, 30), 30, a);
    await extractFrame(CODED, frameToUs(151, 30), 30, b);
    // Act
    const ssim = await ssimOf(a, b);
    // Assert
    expect(ssim).toBeLessThan(1);
    expect(ssim).toBeGreaterThan(0);
  });

  it('test_golden_probeDurationUs_coded_10s_within_one_frame', async () => {
    // Act
    const us = await probeDurationUs(CODED);
    // Assert
    expect(Math.abs(us - 10_000_000)).toBeLessThanOrEqual(frameToUs(1, 30));
  });
});
