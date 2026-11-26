// S9: the seams between video segments are invisible and inaudible. Frame codes at and around every cut, a 60 s export with the
// default rule, a sine across the seams, and the A/V offset of a beepflash clip after 9 seams (AC-012/013/036/037).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { VENDOR_BIN } from '../media/media-harness';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { measureAvOffsetFrames } from '../../support/av-sync';
import { frameCodes, probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);
const repeat = (xs: number[], n: number): number[] => Array.from({ length: n }, () => xs).flat();
const S = 1_000_000;
let h: ExportHarness;

/** `count` clips of the first `frames` frames of the coded fixture, back to back. */
function codedProject(count: number, frames: number) {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const clips = Array.from({ length: count }, (_, k) => makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: frameToUs(k * frames, 30), sourceOutUs: frameToUs(frames, 30) }));
  return makeProject({ assets: [asset], tracks: [v], clips });
}

describe('segment seams (rule 3 s / 2 s / 4 s)', () => {
  beforeAll(() => void (h = setupExportHarness({ segmentRule: { targetUs: 3 * S, minUs: 2 * S, maxUs: 4 * S } })));
  afterAll(() => h.cleanup());

  it('test_exportSegments_every_seam_frame_codes_consecutive_no_dup_no_drop', async () => {
    // Arrange: 3 clips of 270 frames (9 s): cuts every 90 frames, so seams fall inside clips (90, 180, ...) and on clip edges (270, 540)
    // Act
    const { outcome, output } = await h.run(codedProject(3, 270), { out: 'seams.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const codes = await frameCodes(output);
    expect(codes).toHaveLength(810);
    for (const seam of range(1, 9).map((k) => k * 90)) expect([codes[seam - 1], codes[seam]]).toEqual([(seam - 1) % 270, seam % 270]); // c-1 and c
    expect(codes).toEqual(repeat(range(0, 270), 3));
  }, 300_000);

  it('test_exportSegments_sine_across_seams_no_click_no_gap', async () => {
    // Arrange: audio only (the picture is black segments): 10 s of a 1 kHz sine, seams at 2, 4, 6, 8 s
    const asset = h.asset('sine-1khz-10s.wav', { hasAudio: true, durationUs: 10 * S });
    asset.kind = 'audio';
    const a = makeTrack('audio');
    const project = makeProject({ assets: [asset], tracks: [a], clips: [makeClip({ trackId: a.id, assetId: asset.id, sourceOutUs: 10 * S })] });
    // Act
    const { outcome, output } = await h.run(project, { out: 'sine.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const pcm = execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-i', output, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    const x = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4);
    const maxStep = (from: number, to: number): number => {
      let m = 0;
      for (let n = Math.max(1, from); n < Math.min(x.length, to); n++) m = Math.max(m, Math.abs((x[n] ?? 0) - (x[n - 1] ?? 0)));
      return m;
    };
    const reference = maxStep(48_000, 72_000); // [1.0, 1.5] s
    expect(reference).toBeGreaterThan(0.01);
    for (const seamS of [2, 4, 6, 8]) {
      const from = Math.round((seamS - 0.02) * 48_000);
      const to = Math.round((seamS + 0.02) * 48_000);
      expect(maxStep(from, to)).toBeLessThanOrEqual(reference * 1.2);
      let quiet = 0;
      let longest = 0;
      for (let n = from; n < to; n++) {
        quiet = Math.abs(x[n] ?? 0) < 1e-4 ? quiet + 1 : 0;
        longest = Math.max(longest, quiet);
      }
      expect(longest).toBeLessThan(48);
    }
  }, 300_000);

  it('test_exportSegments_beepflash_30s_av_offset_le_1_frame_after_6_seams', async () => {
    // Arrange: 30 s, cut every 3 s = 9 seams
    const asset = h.asset('beepflash-1080p30-30s.mp4', { durationUs: 30 * S });
    const v = makeTrack('video');
    const project = makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 30 * S })] });
    // Act
    const { outcome, output } = await h.run(project, { out: 'beepflash.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const m = await measureAvOffsetFrames(output, 30);
    expect(m.events).toBe(3);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
  }, 300_000);
});

describe('segment seams (default rule)', () => {
  beforeAll(() => void (h = setupExportHarness()));
  afterAll(() => h.cleanup());

  it('test_exportSegments_default_rule_60s_two_seams_codes_exact_1800_frames_cfr', async () => {
    // Arrange: 6 clips of the 300-frame fixture = 60 s; the default rule cuts at 25 s and 50 s
    // Act
    const { outcome, output } = await h.run(codedProject(6, 300), { out: 'default60.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const facts = probeFacts(output);
    expect(facts.video).toMatchObject({ nb_frames: 1800, avg_frame_rate: '30/1', r_frame_rate: '30/1' });
    const codes = await frameCodes(output);
    expect(codes).toEqual(repeat(range(0, 300), 6));
    for (const seam of [750, 1500]) expect([codes[seam - 1], codes[seam]]).toEqual([(seam - 1) % 300, seam % 300]);
  }, 300_000);
});
