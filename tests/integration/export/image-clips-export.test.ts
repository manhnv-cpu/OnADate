// T-111 (FR-005 AC 2-4, A5-1/A5-3/A5-4) export of still-image clips with real ffmpeg: 11 pictures x 1.406 s back to back in 9:16, a
// landscape picture letterboxed, the EXIF-6 picture upright (ffmpeg's autorotate, spike branch A), and the preview's still frame of an
// image (media:stillFrame) decoded through the same looped image2 input.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { usToFrame } from '@shared/time';
import { createStillFrameService } from '../../../src/main/media/still-frame-service';
import { probeFile } from '../../../src/main/media/probe';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { VENDOR_BIN } from '../media/media-harness';
import { probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

const W = 1080;
const H = 1920;
const CLIP_US = 1_406_000;
const FRAME_US = 1_000_000 / 30;
const NAMES = ['img-landscape-4000x3000.jpg', 'img-portrait-3000x4000.jpg', 'img-portrait-exif6-4000x3000.jpg'];

let h: ExportHarness;
let eleven: { output: string; done: boolean };
const assets = new Map<string, MediaAsset>();

async function imageAsset(name: string): Promise<MediaAsset> {
  const originalPath = h.place(name, name);
  const probed = await probeFile(originalPath);
  if (!probed.ok || probed.data.kind !== 'image') throw new Error(`${name} did not probe as an image`);
  return makeAsset({ kind: 'image', originalPath, probe: probed.data.probe });
}

function project(clipAssets: MediaAsset[]): ProjectV1 {
  const v = makeTrack('video');
  // the source window is arbitrary inside the 60 min picture: export ignores it
  const clips = clipAssets.map((a, k) => makeClip({ trackId: v.id, assetId: a.id, timelineStartUs: k * CLIP_US, sourceInUs: 120_000_000, sourceOutUs: 120_000_000 + CLIP_US }));
  return makeProject({ settings: { aspect: '9:16', width: W, height: H, fps: 30, sampleRate: 48000 }, assets: [...new Set(clipAssets)], tracks: [v], clips });
}

/** RGB of the 8x8 block at (x, y) of frame `index` (0-based) of `file`. */
function rgbAt(file: string, index: number, x: number, y: number): number[] {
  const out = execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-i', file, '-vf', `trim=start_frame=${index},crop=w=8:h=8:x=${x}:y=${y},scale=w=1:h=1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  return [...out.subarray(0, 3)];
}
const isRed = ([r, g, b]: number[]): boolean => (r ?? 0) > 180 && (g ?? 255) < 80 && (b ?? 255) < 80;
const isBlack = (rgb: number[]): boolean => rgb.every((c) => c < 24);

beforeAll(async () => {
  h = setupExportHarness();
  for (const name of NAMES) assets.set(name, await imageAsset(name));
  const order = Array.from({ length: 11 }, (_, k) => assets.get(NAMES[k % 3] ?? '') as MediaAsset);
  const run = await h.run(project(order), { presetId: 'vertical1080', out: 'eleven.mp4' });
  eleven = { output: run.output, done: run.outcome.done };
}, 600_000);
afterAll(() => h.cleanup());

describe('image clips export', () => {
  it('test_imageExport_11_clips_of_1406000us_duration_15466000us_within_1_frame', () => {
    // Arrange + Act: beforeAll exported 11 x 1.406 s (landscape, portrait, EXIF-6, ...)
    // Assert: 15 466 000 us +- 1 frame, 1080x1920
    expect(eleven.done).toBe(true);
    const facts = probeFacts(eleven.output);
    expect(facts.video).toMatchObject({ width: W, height: H, avg_frame_rate: '30/1' });
    expect(Math.abs(facts.durationS * 1_000_000 - 11 * CLIP_US)).toBeLessThanOrEqual(FRAME_US);
  });

  it('test_imageExport_frame_count_equals_timeline_frames', () => {
    // Arrange
    const expected = usToFrame(11 * CLIP_US, 30);
    // Act
    const facts = probeFacts(eleven.output);
    // Assert: every timeline frame is in the file once (no frame lost at the 10 image seams)
    expect(expected).toBe(464);
    expect(facts.video?.nb_frames).toBe(expected);
  });

  it('test_imageExport_landscape_in_9x16_letterboxed_rows_black_centre_not', () => {
    // Arrange: frame 10 is inside the first clip (the 4000x3000 landscape): scaled to 1080x810, centred, rows 0..554 and 1365..1919 padded
    // Act
    const top = rgbAt(eleven.output, 10, 536, 100);
    const bottom = rgbAt(eleven.output, 10, 536, 1800);
    const centre = rgbAt(eleven.output, 10, 536, 956);
    // Assert: pad rows black (A5-4), the picture's grey centre square is not
    expect([isBlack(top), isBlack(bottom)]).toEqual([true, true]);
    expect(Math.min(...centre)).toBeGreaterThan(90);
  });

  it('test_imageExport_exif6_marker_red_in_top_left', () => {
    // Arrange: frame 100 is inside the third clip (EXIF 6, shown 3000x4000 -> 1080x1440 at y 240); the red marker is the displayed top-left 400 px = 144 px
    // Act
    const topLeft = rgbAt(eleven.output, 100, 40, 280);
    const topRight = rgbAt(eleven.output, 100, 1000, 280);
    // Assert (A5-1)
    expect(isRed(topLeft)).toBe(true);
    expect(isRed(topRight)).toBe(false);
    expect(isBlack(rgbAt(eleven.output, 100, 540, 100))).toBe(true); // above the picture: pad
  });

  it('test_stillFrame_image_asset_returns_the_upright_picture', async () => {
    // Arrange: the preview's paused frame of the EXIF-6 picture at a source time 30 min into the never-ending source
    const service = createStillFrameService({ binPath: () => join(VENDOR_BIN, 'ffmpeg') });
    const asset = assets.get('img-portrait-exif6-4000x3000.jpg') as MediaAsset;
    // Act
    const r = await service.render({ asset, sourceUs: 1_800_000_000, fps: 30, width: W, height: H });
    // Assert: RGBA of 1080x1920, red at the same spot as in the export
    if (!r.ok) throw new Error(`${r.error.code} ${JSON.stringify(r.error.details ?? {})}`);
    const px = (x: number, y: number): number[] => [...r.data.rgba.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)];
    expect(r.data.rgba.length).toBe(W * H * 4);
    expect(isRed(px(40, 280))).toBe(true);
    expect(isRed(px(1000, 280))).toBe(false);
  }, 60_000);
});
