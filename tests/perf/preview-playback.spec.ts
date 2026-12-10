// AC-015 / AC-016 of the preview engine (P07), measured in the real app with real fixtures and real proxies.
//  - AC-015: 2 video tracks (1080p30 proxies) + the clip's own audio + a music track, 60 s of playback: >= 30 fps content rate
//    and at most 5% dropped frames. The 30 fps rate is the content's own rate, so "fps" can only approach 30 from below by the
//    drop share: the check is `dropped <= 5%` and `fps >= 30 * 0.95` (the audio-visual clock is the master, frames are not repeated).
//    P14: the scene carries 3 text overlays on a text track (AC-015 as worded), rasterised and composited while it plays.
//    The decoder is asked as well (rVFC presented frames, getVideoPlaybackQuality dropped frames), PER VIDEO TRACK and judged on
//    the WORST track, never on an average over the tracks (one track losing 5% would move the average by 2.5%): if the statistics
//    and the decoder disagree the counter is wrong; if the decoder itself dropped frames the loss is real. The statistics call a
//    slot dropped when ANY wanted track had no new frame in it.
//  - AC-016: 50 random seeks (seeded), each timed until the right frame is drawn and one more animation frame has passed: p95 <= 200 ms.
// Numbers come from the machine running this; the spec prints them as `PERF_JSON {...}` and attaches them. NOT a M1 8 GB result.
import { cpus, loadavg } from 'node:os';
import { expect, test } from '@playwright/test';
import { launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { dispose } from '../e2e/timeline/timeline-helpers';
import { hook, importWithProxies, loadComposition } from '../e2e/preview/preview-helpers';
import type { PreviewDebugInfo } from '../../src/renderer/preview-engine/engine-types';
import { frameToUs } from '../../src/shared/time';
import { makeClip, makeTextOverlay, makeTrack } from '../support/project-builder';

const CODED = 'coded-1080p30-h264-10s.mp4';
const MUSIC = 'music-7min.m4a';
const FPS_THRESHOLD = 30 * 0.95;
const DROP_THRESHOLD = 0.05;
const SEEK_P95_MS = 200;
const SEEK_COUNT = 50;
/** The statistics' slot count and the decoder's own frame count of EVERY video track may differ by this share: preroll and seek frames, clip edges. */
const COUNTER_AGREEMENT = 0.05;
const TIMELINE_US = 60_000_000;
const TEXT_OVERLAYS = 3; // AC-015 as worded in P14: 3 text overlays during the run

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

/** Nearest-rank percentile. */
const percentile = (values: number[], p: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? Number.NaN;
};
/** Small seeded PRNG (mulberry32) so the 50 seek positions are the same on every run. */
function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Decoder frames and drops of one video track: the sum over its clips. */
function trackDecoder(byClip: PreviewDebugInfo['decoderFramesByClip'], clipIds: readonly string[]): { presented: number; dropped: number } {
  const total = { presented: 0, dropped: 0 };
  for (const id of clipIds) {
    total.presented += byClip[id]?.presented ?? 0;
    total.dropped += byClip[id]?.dropped ?? 0;
  }
  return total;
}

/** V1 and V2: six 10 s clips each (60 s); V1 keeps its audio, V2 is silent; A1: 60 s of music. Two audio sources at any time. `textCount` overlays (T1)
 * of 15 s are spread over the minute, so text is on screen for most of the run. Returns the clip ids of each video track. */
async function openScene(textCount = 0): Promise<string[][]> {
  const page = launched.page;
  const assets = await importWithProxies(launched, [CODED, MUSIC]);
  const video = assets.get(CODED);
  const music = assets.get(MUSIC);
  if (!video || !music) throw new Error('assets');
  const [v1, v2, a1] = [makeTrack('video', { order: 0, name: 'V1' }), makeTrack('video', { order: 1, name: 'V2' }), makeTrack('audio', { order: 2, name: 'A1' })];
  const row = (trackId: string, audioEnabled: boolean) =>
    Array.from({ length: 6 }, (_, i) => makeClip({ trackId, assetId: video.id, timelineStartUs: i * 10_000_000, sourceInUs: 0, sourceOutUs: 10_000_000, audioEnabled }));
  const musicClip = makeClip({ trackId: a1.id, assetId: music.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: TIMELINE_US });
  const [row1, row2] = [row(v1.id, true), row(v2.id, false)];
  const t1 = makeTrack('text', { order: 3, name: 'T1' });
  const textOverlays = Array.from({ length: textCount }, (_, i) => makeTextOverlay({ trackId: t1.id, timelineStartUs: 3_000_000 + i * 20_000_000, durationUs: 15_000_000, text: `Tiêu đề số ${i + 1}` }));
  await loadComposition(page, { assets: [video, music], tracks: textCount > 0 ? [v1, v2, a1, t1] : [v1, v2, a1], clips: [...row1, ...row2, musicClip], textOverlays });
  return [row1.map((c) => c.id), row2.map((c) => c.id)];
}

const machine = () => ({ cpu: cpus()[0]?.model ?? 'unknown', cores: cpus().length, loadAvg: loadavg().map((n) => Number(n.toFixed(2))) });

// AC-015 floor is fps >= 28.5 (not 30): owner decision 2026-11-16 Q3; the name states the floor the spec enforces.
test('test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct', async () => {
  // Arrange
  test.setTimeout(300_000);
  const testInfo = test.info();
  const page = launched.page;
  const trackClips = await openScene(TEXT_OVERLAYS);
  expect((await hook<{ project: { textOverlays: unknown[] } }>(page, 'getProjectState')).project.textOverlays, 'the text overlays are in the measured project').toHaveLength(TEXT_OVERLAYS);
  await hook<number>(page, 'seekAndWait', 0);
  // Act: play the whole 60 s through the real transport
  await page.getByTestId('preview-play').click();
  await expect.poll(async () => (await hook<{ isPlaying: boolean }>(page, 'getPlaybackState')).isPlaying, { timeout: 120_000, intervals: [500] }).toBe(false);
  const stats = await hook<{ fps: number; presented: number; dropped: number }>(page, 'getPreviewStats');
  const dropRatio = stats.dropped / Math.max(1, stats.presented + stats.dropped);
  const debug = await hook<PreviewDebugInfo>(page, 'getPreviewDebug');
  const slots = stats.presented + stats.dropped;
  const tracks = trackClips.map((ids) => {
    const t = trackDecoder(debug.decoderFramesByClip, ids);
    return { ...t, vsSlots: t.presented / Math.max(1, slots), droppedRatio: t.dropped / Math.max(1, t.presented) };
  });
  const worstVsSlots = Math.max(...tracks.map((t) => Math.abs(t.vsSlots - 1)));
  const worstDroppedRatio = Math.max(...tracks.map((t) => t.droppedRatio));
  const minTrackPresented = Math.min(...tracks.map((t) => t.presented));
  const decoder = { presented: debug.decoderFramesPresented, dropped: debug.decoderFramesDropped, tracks, minTrackPresented, worstVsSlots, worstDroppedRatio };
  const result = { ac: 'AC-015', textOverlays: TEXT_OVERLAYS, ...stats, dropRatio, decoder, thresholds: { fps: FPS_THRESHOLD, dropRatio: DROP_THRESHOLD }, machine: machine() };
  process.stdout.write(`PERF_JSON ${JSON.stringify(result)}\n`);
  await testInfo.attach('ac015.json', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  // Assert
  expect(stats.presented + stats.dropped).toBeGreaterThan(1700); // ~1800 frame slots in 60 s: the whole run was measured
  expect(dropRatio).toBeLessThanOrEqual(DROP_THRESHOLD);
  expect(stats.fps).toBeGreaterThanOrEqual(FPS_THRESHOLD);
  expect(tracks.length, 'a decoder count for every video track').toBe(2);
  expect(minTrackPresented / Math.max(1, slots), 'the worst video track presented fewer frames than the AC allows').toBeGreaterThanOrEqual(1 - DROP_THRESHOLD);
  expect(worstVsSlots, 'statistics and the decoder frame count of the worst track disagree: counter bug').toBeLessThanOrEqual(COUNTER_AGREEMENT);
  expect(worstDroppedRatio, 'the decoder dropped frames on a track: real loss').toBeLessThanOrEqual(DROP_THRESHOLD);
  expect((await hook<{ playFailures: number; glErrors: number }>(page, 'getPreviewDebug')).playFailures).toBe(0);
});

test('test_perf_preview_50_random_seeks_p95_le_200ms', async () => {
  // Arrange
  test.setTimeout(300_000);
  const testInfo = test.info();
  const page = launched.page;
  await openScene();
  const random = prng(42);
  const targets = Array.from({ length: SEEK_COUNT }, () => frameToUs(Math.floor(random() * 59 * 30), 30));
  // Act: paused seeks, one after the other, as a user scrubbing would
  const times: number[] = [];
  for (const us of targets) times.push(await hook<number>(page, 'seekAndWait', us));
  const p50 = percentile(times, 50);
  const p95 = percentile(times, 95);
  const result = { ac: 'AC-016', seeks: times.length, p50, p95, max: Math.max(...times), thresholdMs: SEEK_P95_MS, machine: machine() };
  process.stdout.write(`PERF_JSON ${JSON.stringify(result)}\n`);
  await testInfo.attach('ac016.json', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  // Assert
  expect(p95).toBeLessThanOrEqual(SEEK_P95_MS);
});
