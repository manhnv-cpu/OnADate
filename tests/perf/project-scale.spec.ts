// AC-040 (drag part, owned by the timeline phase): with 200 clips over ~60 minutes, a drag answers within 100 ms (p95).
// Measured inside the page: `performance.now()` at a capture-phase `pointermove` (before any app handler) to the first
// `requestAnimationFrame` callback after it, i.e. after the handler wrote the preview. The drop is measured the same way from
// `pointerup`, which includes the store command, the constraint check and the React re-render of the committed project.
// A second, stricter reading adds a macrotask after that frame callback (`setTimeout 0` inside the rAF), which runs after
// the frame was produced; the threshold applies to both readings. Neither is a compositor/GPU presentation timestamp.
import { expect, test } from '@playwright/test';
import { launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { dispose, dragBy, hook, itemLocator, openProject } from '../e2e/timeline/timeline-helpers';
import { makeAsset, makeClip, makeProject, makeTrack } from '../support/project-builder';

const THRESHOLD_MS = 100; // fixed in P00; AC-040
const ITERATIONS = 50;

interface Samples {
  move: number[];
  drop: number[];
  movePaint: number[];
  dropPaint: number[];
}

/** Nearest-rank percentile. */
function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? Number.NaN;
}

/** 4 video tracks x 50 clips of 17 s every 72 s: 200 clips, the last one ends at 3 545 s (~59 min). */
function bigProject() {
  const asset = makeAsset();
  asset.probe.durationUs = 17_000_000;
  const tracks = Array.from({ length: 4 }, (_, i) => makeTrack('video', { order: i, name: `V${i + 1}` }));
  const clips = tracks.flatMap((t) => Array.from({ length: 50 }, (_, i) => makeClip({ trackId: t.id, assetId: asset.id, timelineStartUs: i * 72_000_000, sourceOutUs: 17_000_000 })));
  return { project: makeProject({ assets: [asset], tracks, clips }), first: clips[0] };
}

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched); // the project is dirty after the drags: a graceful close would wait for the close-guard dialog
});

async function measureDrags(pxPerSecond: number): Promise<Samples> {
  const page = launched.page;
  const { project, first } = bigProject();
  if (!first) throw new Error('no clips');
  await openProject(page, project);
  await hook(page, 'timelineSetZoom', pxPerSecond);
  const clip = itemLocator(page, first.id);
  await expect(clip).toBeVisible();
  await page.evaluate(() => {
    const store: Samples = { move: [], drop: [], movePaint: [], dropPaint: [] };
    Object.assign(window, { __perf: store });
    const after = (frame: number[], painted: number[]): void => {
      const t0 = performance.now();
      requestAnimationFrame(() => {
        frame.push(performance.now() - t0);
        setTimeout(() => void painted.push(performance.now() - t0), 0);
      });
    };
    window.addEventListener('pointermove', () => after(store.move, store.movePaint), true);
    window.addEventListener('pointerup', () => after(store.drop, store.dropPaint), true);
  });
  for (let i = 0; i < ITERATIONS; i++) {
    await dragBy(page, clip, i % 2 === 0 ? 120 : -120); // right then back: always into free space
    await page.waitForTimeout(40); // let the pending frame callbacks report
  }
  const samples = await page.evaluate(() => (window as unknown as { __perf: Samples }).__perf);
  expect((await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { project: { clips: unknown[] } }).project.clips.length))).toBe(200);
  return samples;
}

function report(label: string, s: Samples): number[] {
  const p95s = [s.move, s.drop, s.movePaint, s.dropPaint].map((v) => percentile(v, 95));
  const [move, drop, movePaint, dropPaint] = p95s.map((v) => v.toFixed(1));
  process.stdout.write(
    `PERF ${label}: p95 ms: pointermove->rAF ${move} (n=${s.move.length}), pointermove->after-frame ${movePaint}, pointerup+commit->rAF ${drop} (n=${s.drop.length}), pointerup+commit->after-frame ${dropPaint}; threshold ${THRESHOLD_MS}\n`,
  );
  return p95s;
}

test('test_perf_timeline_200clips_60min_drag_pointer_to_paint_le_100ms', async () => {
  // Arrange + Act
  const samples = await measureDrags(50);
  const p95 = report('200 clips, 50 px/s', samples);
  // Assert
  expect(samples.drop.length).toBeGreaterThanOrEqual(ITERATIONS - 2);
  for (const v of p95) expect(v).toBeLessThanOrEqual(THRESHOLD_MS);
});

test('test_perf_timeline_200clips_60min_drag_zoomed_out_2pxs_le_100ms', async () => {
  const samples = await measureDrags(2);
  const p95 = report('200 clips, 2 px/s', samples);
  expect(samples.drop.length).toBeGreaterThanOrEqual(ITERATIONS - 2);
  for (const v of p95) expect(v).toBeLessThanOrEqual(THRESHOLD_MS);
});
