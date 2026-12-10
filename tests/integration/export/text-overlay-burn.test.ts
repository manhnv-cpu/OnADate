// P10a: a text picture and a subtitle cue are burned into the export exactly in their frames (AC-017, AC-021 export part), also on both
// sides of a segment cut (ADR-004 Amendment 2026-11-24 + ADR-005 a3). Real ffmpeg, real fixture, real job runner; the pictures are solid
// PNGs from solidPng, so "is it drawn" is a luma reading of a small patch of every exported frame, compared with a no-text export.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { planSegments } from '@shared/export-compiler/segment-plan';
import type { ProjectV1 } from '@shared/project/project-types';
import { SUBTITLE_POSITION, overlayOriginPx } from '@shared/text-overlay/overlay-geometry';
import { frameToUs } from '@shared/time';
import { VENDOR_BIN } from '../media/media-harness';
import { makeClip, makeCue, makeProject, makeTextOverlay, makeTrack } from '../../support/project-builder';
import { solidPng } from '../../support/png-fixture';
import { probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

const S = 1_000_000;
const F = (frame: number): number => frameToUs(frame, 30);
const FRAME = { width: 1920, height: 1080 };
const RULE = { targetUs: 3 * S, minUs: 2 * S, maxUs: 4 * S };
const WHITE = [255, 255, 255, 255] as const;
const BLACK = [0, 0, 0, 255] as const; // the coded clip is mid-gray (luma ~125) around the frame centre: white and black both stand out from it
let h: ExportHarness;

/** Mean luma (0-255, studio range as written by the encoder) of an 8x8 patch at (x, y), one value per exported frame. */
function lumaSeries(file: string, x: number, y: number): number[] {
  const raw = execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-i', file, '-an', '-vf', `crop=8:8:${x}:${y},format=pix_fmts=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  return Array.from({ length: raw.length / 64 }, (_, k) => raw.subarray(k * 64, k * 64 + 64).reduce((a, b) => a + b, 0) / 64);
}

/** The 10 s coded clip on a video track, plus whatever the test adds. */
function project(extra: (tracks: { text: ReturnType<typeof makeTrack>; sub: ReturnType<typeof makeTrack> }) => Partial<ProjectV1>): ProjectV1 {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const text = makeTrack('text');
  const sub = makeTrack('subtitle');
  return makeProject({ assets: [asset], tracks: [v, text, sub], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 10 * S })], ...extra({ text, sub }) });
}

/** Every frame in [from, to) reads between `low` and `high`. */
const allIn = (series: number[], from: number, to: number, low: number, high: number): boolean => series.slice(from, to).every((v) => v >= low && v <= high);
/** Frames outside [from, to) read like the no-text export (encoder noise only). */
const restLikePlain = (series: number[], plain: number[], from: number, to: number): boolean => series.every((v, k) => (k >= from && k < to) || Math.abs(v - (plain[k] ?? 0)) <= 10);

describe('text burn-in (rule 3 s / 2 s / 4 s)', () => {
  let plain: string; // the clip exported with no text at all
  beforeAll(async () => {
    h = setupExportHarness({ segmentRule: RULE });
    const r = await h.run(project(() => ({})), { out: 'plain.mp4' });
    if (!r.outcome.done) throw new Error('the no-text export failed');
    plain = r.output;
  }, 300_000);
  afterAll(() => h.cleanup());

  it('test_export_text_png_visible_only_inside_its_frames', async () => {
    // Arrange: a 200x100 white picture centred on the frame, shown in frames 60-119 (2 s-4 s) over a clip that reads ~125 there
    const o = makeTextOverlay({ trackId: '', timelineStartUs: F(60), durationUs: F(60), position: { x: 0.5, y: 0.5, anchor: 'center' } });
    const withText = project(({ text }) => ({ textOverlays: [{ ...o, trackId: text.id }] }));
    const { x, y } = overlayOriginPx(o.position, { width: 200, height: 100 }, FRAME);
    // Act
    const out = await h.run(withText, { out: 'text.mp4', rasters: [{ refId: o.id, png: solidPng(200, 100, [...WHITE]), width: 200, height: 100 }] });
    // Assert
    expect(out.outcome).toMatchObject({ done: true });
    expect(probeFacts(out.output).video).toMatchObject({ nb_frames: 300, avg_frame_rate: '30/1' });
    const inside = lumaSeries(out.output, x + 96, y + 46);
    const insidePlain = lumaSeries(plain, x + 96, y + 46);
    expect(inside).toHaveLength(300);
    expect(allIn(inside, 60, 120, 240, 255)).toBe(true); // white in all 60 frames, the first and the last included
    expect(allIn(insidePlain, 60, 120, 100, 150)).toBe(true); // the clip is not white there: the reading discriminates
    expect(restLikePlain(inside, insidePlain, 60, 120)).toBe(true); // no frame before or after carries the picture
    const beside = lumaSeries(out.output, x - 40, y + 46); // same row, left of the picture: the picture is where overlayOriginPx says, not wider
    expect(restLikePlain(beside, lumaSeries(plain, x - 40, y + 46), 0, 0)).toBe(true);
  }, 300_000);

  it('test_export_cues_on_both_sides_of_a_segment_cut', async () => {
    // Arrange: cue A frames 60-89 (white), cue B frames 90-119 (black) touch at frame 90, where the plan cuts the video
    const a = makeCue({ trackId: '', startUs: F(60), endUs: F(90) });
    const b = makeCue({ trackId: '', startUs: F(90), endUs: F(120) });
    const withCues = project(({ sub }) => ({ subtitleCues: [{ ...a, trackId: sub.id }, { ...b, trackId: sub.id }] }));
    const origin = overlayOriginPx(SUBTITLE_POSITION, { width: 400, height: 80 }, FRAME);
    const probe = { x: origin.x + 196, y: origin.y + 36 }; // inside both pictures (the 300x60 one is centred on the same point)
    // Act
    const out = await h.run(withCues, {
      out: 'cues.mp4',
      rasters: [
        { refId: a.id, png: solidPng(400, 80, [...WHITE]), width: 400, height: 80 },
        { refId: b.id, png: solidPng(300, 60, [...BLACK]), width: 300, height: 60 },
      ],
    });
    // Assert: a cut sits exactly between them, and every frame shows the right cue (or none)
    expect(planSegments(withCues, 30, RULE).map((w) => w.startF)).toContain(90);
    expect(out.outcome).toMatchObject({ done: true });
    const luma = lumaSeries(out.output, probe.x, probe.y);
    expect(luma).toHaveLength(300);
    expect(allIn(luma, 60, 90, 240, 255)).toBe(true); // A: white
    expect(allIn(luma, 90, 120, 0, 30)).toBe(true); // B: black, from the very frame the cut falls on
    expect(restLikePlain(luma, lumaSeries(plain, probe.x, probe.y), 60, 120)).toBe(true);
  }, 300_000);

  it('test_export_burn_off_draws_no_cue_and_needs_no_cue_picture', async () => {
    // Arrange: one cue in frames 30-59, subtitles switched off, no picture sent
    const c = makeCue({ trackId: '', startUs: F(30), endUs: F(60) });
    const p = project(({ sub }) => ({ subtitleCues: [{ ...c, trackId: sub.id }] }));
    const origin = overlayOriginPx(SUBTITLE_POSITION, { width: 400, height: 80 }, FRAME);
    // Act
    const out = await h.run(p, { out: 'burn-off.mp4', burnSubtitles: false });
    // Assert: exported with every frame like the no-text export
    expect(out.outcome).toMatchObject({ done: true });
    expect(probeFacts(out.output).video).toMatchObject({ nb_frames: 300 });
    expect(restLikePlain(lumaSeries(out.output, origin.x + 196, origin.y + 36), lumaSeries(plain, origin.x + 196, origin.y + 36), 0, 0)).toBe(true);
  }, 300_000);
});
