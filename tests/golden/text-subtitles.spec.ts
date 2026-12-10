// WYSIWYG of text and subtitles (NFR-004, AC-017, AC-021): the preview picture vs the exported picture.
// Every pair must score >= MATCH_MIN_SSIM, and BOTH pictures of a sample must show the text (or not) where the project says, at the size
// and position the project says: SSIM alone passes a text missing on one side (0.966 with vs without) and a text missing on both.
// If a case fails, its pictures stay in golden-artifacts/<case>/ (keepArtifacts) and the per-frame SSIM is in the assertion message.
import { expect, test } from '@playwright/test';
import { planSegments } from '../../src/shared/export-compiler/segment-plan';
import { frameToUs, usToFrame } from '../../src/shared/time';
import { makeAsset, makeProject } from '../support/project-builder';
import { BURN_IN_FRAMES, CUE_AT_FRAME, FIXTURE_A, S, burnInProject, cueActiveAt, cueWidthAt, cutProject, defaultStyleSubtitleProject, framesInRange, framesToUs, singleClipProject } from './text-subtitle-cases';
import { SUBTITLE_INK, TEXT_INK, TEXT_INK_VERTICAL, boxProblem, inkOf, inkProblem, pngSize } from './text-subtitle-pixels';
import type { InkSpec } from './text-subtitle-pixels';
import { goldenArtifactPaths, runGoldenCase } from './golden-harness';
import type { GoldenCase, GoldenResult } from './golden-harness';
import { ssimOf } from './golden-frames';

/** Owner Q1=A (2026-12-01): floor of the text and subtitle match cases. DEFAULT_MIN_SSIM (0.95, the AC's, in the harness) is untouched. Measured min: 0.990-0.996. */
const MATCH_MIN_SSIM = 0.98;
const MIN_SIMILAR = 0.99; // two pictures that differ only by encoder noise score above this; a missing text or subtitle scores below it
type Side = 'preview' | 'export';

const frameOf = (tUs: number): number => usToFrame(tUs, 30);
const perFrame = (r: GoldenResult): string => r.ssims.map((s) => `${frameOf(s.tUs)}:${s.ssim.toFixed(4)}`).join(' ');
const picture = (r: GoldenResult, tUs: number, side: Side): string => {
  if (r.artifactsDir === null) throw new Error('case ran without keepArtifacts');
  return goldenArtifactPaths(r.artifactsDir, tUs, 30)[side];
};
const run = (c: Omit<GoldenCase, 'keepArtifacts'>): Promise<GoldenResult> => runGoldenCase({ ...c, keepArtifacts: true });
const log = (name: string, r: GoldenResult, extra: Record<string, unknown> = {}): void =>
  void process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: name, min: r.min, frames: perFrame(r), artifactsDir: r.artifactsDir, ...extra })}\n`);
/** Export length is the timeline length, to within one frame. */
const expectDuration = (r: GoldenResult, seconds: number): void => expect(Math.abs(r.exportDurationUs - seconds * S)).toBeLessThanOrEqual(frameToUs(1, 30));

interface Expect {
  ink: InkSpec;
  shouldShow: (tUs: number, side: Side) => boolean;
  /** Expected ink-box width of the item shown at a sample (tells which cue it is). */
  cueWidth?: (tUs: number) => number | undefined;
  /** Literal picture size (not read from EXPORT_PRESETS: a wrong preset table moves preview and export together). */
  width: number;
  height: number;
}
/** Problems in both pictures of every sample (size, ink present/absent, ink position) and the dark-pixel counts "frame:preview/export" for the log. */
function survey(r: GoldenResult, o: Expect): { problems: string[]; darkPx: string } {
  const problems: string[] = [];
  const darkPx = r.ssims.map(({ tUs }) => {
    const dark = (['preview', 'export'] as const).map((side) => {
      const png = picture(r, tUs, side);
      const size = pngSize(png);
      if (size.width !== o.width || size.height !== o.height) problems.push(`frame ${frameOf(tUs)} ${side}: ${size.width}x${size.height}, want ${o.width}x${o.height}`);
      const ink = inkOf(png, o.ink.scan);
      const bad = inkProblem(ink, o.ink, o.shouldShow(tUs, side), o.cueWidth?.(tUs));
      if (bad !== null) problems.push(`frame ${frameOf(tUs)} ${side}: ${bad}`);
      return ink.dark;
    });
    return `${frameOf(tUs)}:${dark.join('/')}`;
  });
  return { problems, darkPx: darkPx.join(' ') };
}
/** Logs the case and returns what `survey` found; every test expects []. */
function check(name: string, r: GoldenResult, o: Expect, extra: Record<string, unknown> = {}): string[] {
  const s = survey(r, o);
  log(name, r, { ...extra, darkPxPreviewSlashExport: s.darkPx });
  return s.problems;
}
const HD = { width: 1920, height: 1080 };

test.describe('AC-017 text', () => {
  test('test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095', async () => {
    // Arrange: A at 0, text 2-8 s (frames 60-239), 20 frames evenly inside the range
    const frames = framesInRange(60, 240, 20);
    // Act
    const r = await run({ name: 'text-vi-1080p', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => singleClipProject(a, { overlay: true }), sampleTimesUs: framesToUs(frames) });
    // Assert
    expect(r.ssims.map((s) => frameOf(s.tUs))).toEqual(frames);
    expectDuration(r, 10);
    expect(check('text-vi-1080p', r, { ink: TEXT_INK, shouldShow: () => true, ...HD })).toEqual([]);
    expect(r.min, `per-frame SSIM (frame:ssim): ${perFrame(r)}; pairs in ${r.artifactsDir}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_text_over_cut_boundary_frames_ssim_ge_095', async () => {
    // Arrange: clips cut at frame 120, text 3-6 s = frames [90, 180); both sides of the text edges and of the clip cut
    const frames = [89, 90, 119, 120, 179, 180];
    // Act
    const r = await run({ name: 'text-cut-1080p', fixtures: [FIXTURE_A], presetId: '1080p', build: cutProject, sampleTimesUs: framesToUs(frames) });
    // Assert
    expect(r.ssims.map((s) => frameOf(s.tUs))).toEqual(frames);
    expectDuration(r, 8);
    expect(check('text-cut-1080p', r, { ink: TEXT_INK, shouldShow: (t) => t >= 3 * S && t < 6 * S, ...HD })).toEqual([]);
    expect(r.min, `per-frame SSIM (frame:ssim): ${perFrame(r)}; pairs in ${r.artifactsDir}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_text_only_inside_range_vs_no_text_export', async () => {
    test.setTimeout(300_000);
    // Arrange: the same project with and without the text. Range = frames [60, 240): both edge frames (59/60, 239/240) and 2 frames well outside each side
    const outside = [20, 45, 59, 240, 250, 280];
    const inside = [60, 90, 150, 200, 230, 239];
    const times = framesToUs([...outside, ...inside]);
    const shown = (t: number): boolean => t >= 2 * S && t < 8 * S;
    // Act
    const withText = await run({ name: 'text-range-with', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => singleClipProject(a, { overlay: true }), sampleTimesUs: times });
    const without = await run({ name: 'text-range-without', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => singleClipProject(a, { overlay: false }), sampleTimesUs: times });
    const again = await run({ name: 'text-range-without-again', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => singleClipProject(a, { overlay: false }), sampleTimesUs: times });
    const between = new Map<number, number>();
    for (const tUs of times) between.set(frameOf(tUs), await ssimOf(picture(withText, tUs, 'export'), picture(without, tUs, 'export')));
    const list = [...between].map(([k, v]) => `${k}:${v.toFixed(4)}`).join(' ');
    const noise = Math.min(...(await Promise.all(times.map((tUs) => ssimOf(picture(without, tUs, 'export'), picture(again, tUs, 'export'))))));
    // Assert: the encoder is deterministic (the same no-text project twice is the same picture), so a difference below is the text, or what the text did to the encoder.
    // This premise holds on this machine only (Apple M2, h264_videotoolbox, keyframe every 12 frames): a red here means "the encoder is not deterministic here", not a product bug.
    expect(noise, 'SSIM of the no-text project exported twice, worst frame').toBeGreaterThanOrEqual(0.9999);
    expect(check('text-range-with', withText, { ink: TEXT_INK, shouldShow: shown, ...HD }, { betweenWithAndWithoutText: list })).toEqual([]);
    expect(check('text-range-without', without, { ink: TEXT_INK, shouldShow: () => false, ...HD })).toEqual([]);
    for (const k of outside) expect(between.get(k) ?? 0, `frame ${k} is outside the text range; SSIM(with, without) = ${list}`).toBeGreaterThanOrEqual(MIN_SIMILAR);
    for (const k of inside) expect(between.get(k) ?? 1, `frame ${k} is inside the text range; SSIM(with, without) = ${list}`).toBeLessThan(MIN_SIMILAR);
    expect(withText.min, `preview vs export, text project: ${perFrame(withText)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
    expect(without.min, `preview vs export, no-text project: ${perFrame(without)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_vertical1080_text_ssim_ge_095', async () => {
    // Arrange: 1080x1920 project and preset; white text with a black outline of 3 x 1920/1080 = 5.3 px (owner Q5), same in preview and export
    const frames = framesInRange(60, 240, 10);
    // Act
    const r = await run({ name: 'text-vertical1080', fixtures: [FIXTURE_A], presetId: 'vertical1080', build: (a) => singleClipProject(a, { overlay: true, vertical: true }), sampleTimesUs: framesToUs(frames) });
    // Assert: both pictures are exactly 1080x1920 and carry the text, centred
    expect(r.ssims.map((s) => frameOf(s.tUs))).toEqual(frames);
    expectDuration(r, 10);
    expect(check('text-vertical1080', r, { ink: TEXT_INK_VERTICAL, shouldShow: () => true, width: 1080, height: 1920 })).toEqual([]);
    expect(r.min, `per-frame SSIM (frame:ssim): ${perFrame(r)}; pairs in ${r.artifactsDir}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });
});

test.describe('AC-021 subtitles', () => {
  test('test_golden_burnin_plan_cuts_segment_at_frame_750', () => {
    // Arrange: the 50 s burn-in project (pure, no app)
    const project = makeProject({ ...burnInProject(new Map([[FIXTURE_A, makeAsset()]]), { cues: true }) });
    // Act
    const cuts = planSegments(project, 30).map((seg) => seg.startF);
    // Assert: segment 1 starts on the edge where the two cues touch (AC-021)
    expect(cuts[1]).toBe(750);
  });

  test('test_golden_burnin_cue_oracle_rounds_off_grid_edges_like_adr005', () => {
    // Arrange: cue 30.017-31.234 s = frames 900.51-937.02; ADR-005 D3 rounds both edges, so it shows on frames [901, 937)
    const frames = [900, 901, 936, 937];
    // Act
    const shown = frames.map((k) => cueActiveAt(frameToUs(k, 30)));
    // Assert: literals, not derived from usToFrame
    expect(shown).toEqual([false, true, true, false]);
    // And the cue table agrees with the oracle on every sampled frame: a width is checked only where the table names a cue
    expect(BURN_IN_FRAMES.map((k) => CUE_AT_FRAME[k] !== null)).toEqual(BURN_IN_FRAMES.map((k) => cueActiveAt(frameToUs(k, 30))));
  });

  test('test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095', async () => {
    test.setTimeout(300_000);
    // Arrange: 5 x A, cues touching at the segment cut 750; burn-in on
    // Act
    const r = await run({ name: 'burnin-on-1080p', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => burnInProject(a, { cues: true }), burnSubtitles: true, sampleTimesUs: framesToUs(BURN_IN_FRAMES) });
    // Assert: both pictures show the cue exactly where it is on screen, at y 0.9
    expect(r.ssims.map((s) => frameOf(s.tUs))).toEqual(BURN_IN_FRAMES);
    expectDuration(r, 50);
    expect(check('burnin-on-1080p', r, { ink: SUBTITLE_INK, shouldShow: cueActiveAt, cueWidth: (t) => cueWidthAt(frameOf(t)), ...HD })).toEqual([]);
    expect(r.min, `per-frame SSIM (frame:ssim): ${perFrame(r)}; pairs in ${r.artifactsDir}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  });

  test('test_golden_burnin_off_export_has_no_subtitles', async () => {
    test.setTimeout(300_000);
    // Arrange: frames inside the three cues; burn-in off in both runs
    const frames = [700, 760, 901, 930];
    const times = framesToUs(frames);
    // Act
    const withCues = await run({ name: 'burnin-off-with-cues', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => burnInProject(a, { cues: true }), burnSubtitles: false, sampleTimesUs: times });
    const noCues = await run({ name: 'burnin-off-no-cues', fixtures: [FIXTURE_A], presetId: '1080p', build: (a) => burnInProject(a, { cues: false }), burnSubtitles: false, sampleTimesUs: times });
    const exportVsExport: number[] = [];
    for (const tUs of times) exportVsExport.push(await ssimOf(picture(withCues, tUs, 'export'), picture(noCues, tUs, 'export')));
    const list = frames.map((k, i) => `${k}:${(exportVsExport[i] ?? 0).toFixed(4)}`).join(' ');
    // Assert: the PREVIEW shows the cue, the export holds no subtitle and equals the no-cue export
    expect(check('burnin-off-with-cues', withCues, { ink: SUBTITLE_INK, shouldShow: (_t, side) => side === 'preview', ...HD }, { exportBurnOffVsNoCuesExport: list })).toEqual([]);
    expect(check('burnin-off-no-cues', noCues, { ink: SUBTITLE_INK, shouldShow: () => false, ...HD })).toEqual([]);
    for (const [i, k] of frames.entries()) expect(exportVsExport[i] ?? 0, `frame ${k}; SSIM(export burn-off, export without cues) = ${list}`).toBeGreaterThanOrEqual(MIN_SIMILAR);
    for (const s of withCues.ssims) expect(s.ssim, `frame ${frameOf(s.tUs)}: preview with the cue vs export with burn-in off`).toBeLessThan(MIN_SIMILAR);
  });
});

test('test_golden_burnin_default_subtitle_style_box_ssim_ge_098', async () => {
  test.setTimeout(300_000);
  // Arrange: one cue 2-8 s in DEFAULT_SUBTITLE_STYLE (Regular, no outline, box #00000099), burn-in on; 4 frames inside it; the no-cue project is the reference
  const times = framesToUs(framesInRange(60, 240, 4));
  const base = { fixtures: [FIXTURE_A], presetId: '1080p' as const, burnSubtitles: true, sampleTimesUs: times };
  // Act
  const withCue = await run({ ...base, name: 'default-subtitle-with', build: (a) => defaultStyleSubtitleProject(a, { cue: true }) });
  const noCue = await run({ ...base, name: 'default-subtitle-without', build: (a) => defaultStyleSubtitleProject(a, { cue: false }) });
  const rows = times.flatMap((tUs) => (['preview', 'export'] as const).map((side) => ({ label: `${frameOf(tUs)} ${side}`, ...boxProblem(picture(withCue, tUs, side), picture(noCue, tUs, side)) })));
  log('default-subtitle-with', withCue, { lumaDropAndDrift: rows.map((r) => `${r.label}: ${r.text}`) });
  // Assert: the box is on both sides, the video above it is untouched, both projects match preview vs export
  expect(rows.filter((r) => r.problem !== null).map((r) => `${r.label}: ${r.problem}`)).toEqual([]);
  expect(withCue.min, `per-frame SSIM (frame:ssim): ${perFrame(withCue)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
  expect(noCue.min, `per-frame SSIM, no cue: ${perFrame(noCue)}`).toBeGreaterThanOrEqual(MATCH_MIN_SSIM);
});
