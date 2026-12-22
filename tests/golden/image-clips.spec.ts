// T-111 G5 / A5-2, A5-5 (FR-005): three still pictures on V1 of a 9:16 project (1080x1920), 1.4 s each, hard cuts, preset vertical1080. Preview and
// export must match (SSIM), the file is 1.4 s x 3 = 4.2 s and 1080x1920, and the EXIF-6 picture is turned the right way in BOTH pictures. One run serves every test.
import { expect, test } from '@playwright/test';
import type { GoldenResult } from './golden-harness';
import { goldenArtifactPaths, runGoldenCase } from './golden-harness';
import { isRed, meanRgbAt } from './image-clip-pixels';
import { pngSize } from './text-subtitle-pixels';
import { frameToUs, usToFrame } from '../../src/shared/time';
import type { MediaAsset } from '../../src/shared/project/project-types';
import { makeClip, makeTrack } from '../support/project-builder';

const LANDSCAPE = 'img-landscape-4000x3000.jpg';
const EXIF6 = 'img-portrait-exif6-4000x3000.jpg';
const PORTRAIT = 'img-portrait-3000x4000.jpg';
const NAMES = [LANDSCAPE, EXIF6, PORTRAIT];
const CLIP_US = 1_400_000; // 42 frames at 30 fps
const WIDTH = 1080;
const HEIGHT = 1920;
const MATCH_MIN_SSIM = 0.98;
/**
 * Clip 1 = frames 0-41, clip 2 (EXIF 6) = 42-83, clip 3 = 84-125. Frames next to the cuts (41|42, 83) are in.
 * Frame 84 (first of clip 3) and 85 are NOT: the H.264 encoder (h264_videotoolbox, q 45) needs 3 frames to settle after a hard cut into
 * a detailed picture (testsrc2): measured SSIM export 84 vs its own frame 100: 0.885, 85: 0.976, 86: 0.982, 90+: 0.983. The preview is the
 * same picture in every frame of the clip (SSIM 1.0) and preview 84 vs export 100 is 0.987, so this is encoder warm-up, not a preview/export mismatch.
 */
const FRAMES = [5, 20, 41, 42, 55, 80, 83, 90, 100, 125];
const EXIF_FRAMES = [55, 80];
// The EXIF-6 picture shows 3000x4000 in 1080x1920: 1080 x 1440 px, centred (top edge y 240). Its 400 px marker (3000 px wide = 1080 px) is 144 px square in the displayed top-left.
const PICTURE = { left: 0, top: 240, right: WIDTH, bottom: 1680, marker: 144 };

let memo: Promise<GoldenResult> | null = null;
const golden = (): Promise<GoldenResult> => (memo ??= runGoldenCase({
  name: 'image-clips',
  fixtures: NAMES,
  presetId: 'vertical1080',
  keepArtifacts: true,
  minSsim: MATCH_MIN_SSIM,
  sampleTimesUs: FRAMES.map((k) => frameToUs(k, 30)),
  build: (assets: Map<string, MediaAsset>) => {
    const list = NAMES.flatMap((n) => assets.get(n) ?? []);
    if (list.length !== NAMES.length) throw new Error('a picture was not imported');
    const v1 = makeTrack('video', { order: 0, name: 'V1' });
    return {
      settings: { aspect: '9:16', width: WIDTH, height: HEIGHT, fps: 30, sampleRate: 48000 },
      assets: list,
      tracks: [v1],
      clips: list.map((a, i) => makeClip({ trackId: v1.id, assetId: a.id, timelineStartUs: i * CLIP_US, sourceInUs: 0, sourceOutUs: CLIP_US, audioEnabled: false })),
    };
  },
}));

type Side = 'preview' | 'export';
const sides: Side[] = ['preview', 'export'];
const picture = (r: GoldenResult, tUs: number, side: Side): string => {
  if (r.artifactsDir === null) throw new Error('case ran without keepArtifacts');
  return goldenArtifactPaths(r.artifactsDir, tUs, 30)[side];
};
const perFrame = (r: GoldenResult): string => r.ssims.map((s) => `${usToFrame(s.tUs, 30)}:${s.ssim.toFixed(4)}`).join(' ');

test.describe('FR-005 images', () => {
  test.setTimeout(240_000);

  test('test_golden_images_preview_matches_export_min_ssim_0_98', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert
    process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'image-clips', min: r.min, frames: perFrame(r) })}\n`);
    expect(r.ssims.map((s) => usToFrame(s.tUs, 30))).toEqual(FRAMES);
    expect(r.min, `per-frame SSIM: ${perFrame(r)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_images_export_duration_4200000us_within_1_frame', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert
    expect(Math.abs(r.exportDurationUs - 3 * CLIP_US)).toBeLessThanOrEqual(frameToUs(1, 30));
  });

  test('test_golden_images_exif6_marker_red_top_left_in_preview_and_export', { tag: '@media' }, async () => {
    // Arrange + Act
    const r = await golden();
    // Assert: in the displayed picture the marker is in the top-left corner and nowhere else (a turn the wrong way puts it in another corner)
    const m = PICTURE.marker / 2;
    const spots = {
      topLeft: [PICTURE.left + m, PICTURE.top + m],
      topRight: [PICTURE.right - m, PICTURE.top + m],
      bottomLeft: [PICTURE.left + m, PICTURE.bottom - m],
      bottomRight: [PICTURE.right - m, PICTURE.bottom - m],
    } as const;
    const problems: string[] = [];
    for (const k of EXIF_FRAMES) {
      for (const side of sides) {
        const png = picture(r, frameToUs(k, 30), side);
        for (const [corner, [x, y]] of Object.entries(spots)) {
          const rgb = meanRgbAt(png, x ?? 0, y ?? 0);
          if (isRed(rgb) !== (corner === 'topLeft')) problems.push(`${side} frame ${k} ${corner}: rgb ${rgb.join(',')}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  test('test_golden_images_export_width_1080_height_1920', { tag: '@media' }, async () => {
    // Arrange + Act: the pictures are what the preview captured at the preset size and what ffmpeg decoded from the exported file
    const r = await golden();
    // Assert: read from the PNG headers, not from the preset table: a 4000x3000 picture is not shrunk to a proxy size anywhere
    for (const { tUs } of r.ssims) for (const side of sides) expect(pngSize(picture(r, tUs, side)), `${side} ${usToFrame(tUs, 30)}`).toEqual({ width: WIDTH, height: HEIGHT });
  });
});
