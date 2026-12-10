// Phase 09a step 6, real ffmpeg: the preview's still frame (decoded from the ORIGINAL through the export chain) must show the
// same source frame as the export of the same clip, and look like it (SSIM >= 0.95, ACCEPTANCE_CRITERIA "SSIM", `All:` of the ssim filter).
// If SSIM falls below 0.95 the A2 hypothesis is false: do not lower the threshold, report to the planner.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stillSourceUs } from '@shared/export-compiler/still-frame-pass';
import { frameToUs } from '@shared/time';
import type { MediaAsset } from '@shared/project/project-types';
import { createStillFrameService } from '../../../src/main/media/still-frame-service';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from '../export/export-harness';
import type { ExportHarness } from '../export/export-harness';
import { VENDOR_BIN } from './media-harness';

const W = 1920;
const H = 1080;
const FRAME_BYTES = W * H * 4;
const FF = join(VENDOR_BIN, 'ffmpeg');
const ff = (args: string[], maxBuffer = 1 << 30): { out: Buffer; err: string } => {
  const r = spawnSync(FF, ['-v', 'info', '-nostdin', '-hide_banner', ...args], { maxBuffer });
  if (r.status !== 0) throw new Error(`ffmpeg failed (${r.status}): ${r.stderr.toString().slice(-300)}`);
  return { out: r.stdout, err: r.stderr.toString() };
};

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

/** Frame code (16 blocks, scripts/fixtures/frame-code.mjs) of a 1920x1080 RGBA frame, read at 480x270 gray like `frameCodes` does for a file. */
async function codeOfRgba(rgba: Uint8Array, name: string): Promise<number> {
  const { decodeFrameCode } = (await import(pathToFileURL(resolve(__dirname, '../../../scripts/fixtures/frame-code.mjs')).href)) as { decodeFrameCode(g: Uint8Array, w: number, h: number): number };
  const file = join(h.dir, `${name}.rgba`);
  writeFileSync(file, rgba);
  const gray = ff(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', file, '-vf', 'scale=w=480:h=270:flags=bilinear,format=pix_fmts=gray', '-f', 'rawvideo', '-']).out;
  return decodeFrameCode(gray, 480, 270);
}

interface Measured { codesExport: number[]; codesStill: number[]; ssim: number[]; ms: number[] }

/** Exports ONE clip (240 frames from `inS` of `name`) at 1080p, then decodes 20 spread frames both ways. */
async function measure(name: string, probe: Partial<MediaAsset['probe']>, inS: number): Promise<Measured> {
  const asset = h.asset(name, probe);
  const track = makeTrack('video');
  const clip = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: inS * 1_000_000, sourceOutUs: (inS + 8) * 1_000_000, audioEnabled: false });
  const { outcome, output } = await h.run(makeProject({ assets: [asset], tracks: [track], clips: [clip] }), { out: `still-${Math.random().toString(36).slice(2)}.mp4` });
  expect(outcome).toMatchObject({ done: true });
  const ks = Array.from({ length: 20 }, (_, i) => i * 12); // 0..228 of 240 timeline frames
  // the vendored ffmpeg has no `select` filter: take frame k of the export with `trim`
  const exportedFrame = (k: number): Buffer => ff(['-i', output, '-an', '-vf', `trim=start_frame=${k}:end_frame=${k + 1}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']).out;
  const service = createStillFrameService({ binPath: () => FF });
  const m: Measured = { codesExport: [], codesStill: [], ssim: [], ms: [] };
  for (const k of ks) {
    const exported = exportedFrame(k);
    expect(exported.length).toBe(FRAME_BYTES);
    const sourceUs = stillSourceUs(clip, k, 30);
    expect(sourceUs).not.toBeNull();
    const t0 = performance.now();
    const r = await service.render({ asset, sourceUs: sourceUs ?? 0, fps: 30, width: W, height: H });
    m.ms.push(performance.now() - t0);
    if (!r.ok) throw new Error(`still frame ${k} failed: ${r.error.code} ${JSON.stringify(r.error.details ?? {})}`);
    expect(r.data.rgba.length).toBe(FRAME_BYTES);
    m.codesExport.push(await codeOfRgba(exported, `exp-${k}`));
    m.codesStill.push(await codeOfRgba(r.data.rgba, `still-${k}`));
    const a = join(h.dir, `ssim-a-${k}.rgba`);
    writeFileSync(a, r.data.rgba);
    const raw = (f: string): string[] => ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', f];
    const e = join(h.dir, `exp-${k}.rgba`);
    const line = ff([...raw(a), ...raw(e), '-lavfi', 'ssim', '-f', 'null', '-']).err.split('\n').filter((l) => l.includes('SSIM')).pop() ?? '';
    m.ssim.push(Number(/All:([0-9.]+)/.exec(line)?.[1]));
  }
  const sorted = [...m.ms].sort((x, y) => x - y);
  const pct = (p: number): number => Math.round((sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0) * 10) / 10;
  process.stderr.write(`STILL_TIMINGS ${name} ${JSON.stringify({ p50Ms: pct(0.5), p95Ms: pct(0.95), maxMs: pct(1), ssimMin: Math.min(...m.ssim), ssimMean: m.ssim.reduce((s, x) => s + x, 0) / m.ssim.length })}\n`);
  return m;
}

describe('stillFrame against the export (real ffmpeg)', () => {
  it('test_stillFrame_1080p_h264_frame_codes_equal_export_20_of_20', async () => {
    // Arrange + Act
    const m = await measure('coded-1080p30-h264-10s.mp4', {}, 1);
    // Assert: same source frame as the export on all 20, and no frame hangs (< 5 s)
    expect(m.codesStill).toEqual(m.codesExport);
    expect(Math.max(...m.ms)).toBeLessThan(5_000);
  }, 300_000);

  it('test_stillFrame_4k_hevc_vfr_frame_codes_equal_export_and_ssim_ge_095', async () => {
    // Arrange + Act: 4K HEVC, variable frame rate, 20 s into the file
    const m = await measure('coded-2160p30-hevc-vfr-60s.mp4', { durationUs: 60_000_000, width: 3840, height: 2160, isVfr: true, videoCodec: 'hevc', hasAudio: false }, 20);
    // Assert
    expect(m.codesStill).toEqual(m.codesExport);
    expect(Math.min(...m.ssim)).toBeGreaterThanOrEqual(0.95);
    expect(Math.max(...m.ms)).toBeLessThan(5_000);
  }, 300_000);

  it('test_stillFrame_one_frame_later_in_the_source_decodes_the_next_frame_code', async () => {
    // Arrange: control for the two tests above: the frame-code comparison must notice a one-frame shift
    const asset = h.asset('coded-1080p30-h264-10s.mp4');
    const service = createStillFrameService({ binPath: () => FF });
    const at = async (us: number): Promise<number> => {
      const r = await service.render({ asset, sourceUs: us, fps: 30, width: W, height: H });
      if (!r.ok) throw new Error(`still frame failed: ${r.error.code}`);
      return codeOfRgba(r.data.rgba, `control-${us}`);
    };
    // Act
    const codes = [await at(frameToUs(90, 30)), await at(frameToUs(91, 30))];
    // Assert: the source paints frame n with code n
    expect(codes).toEqual([90, 91]);
  }, 60_000);
});
