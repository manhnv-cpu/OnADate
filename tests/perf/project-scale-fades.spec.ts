// AC-040 with fades (P14f): the same 200-clip / 60-minute scene as project-scale.spec.ts, but every clip has a fade from and to black and every
// 10th pair of neighbours on a track is a crossfade in force, so the timeline draws 400 wedges and 20 X markers. Same measuring and same
// 100 ms threshold (P00), copied, not changed. The dragged clip (first of V1) is in no crossfade, so the drag never touches a transition.
import { expect, test } from '@playwright/test';
import { launchApp } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { dispose, dragBy, hook, itemLocator, openProject } from '../e2e/timeline/timeline-helpers';
import { activeCrossfadesByTo } from '../../src/shared/transition-geometry';
import { makeAsset, makeClip, makeProject, makeTrack, makeTransition } from '../support/project-builder';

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

const FADE_US = 1_000_000;
const OVERLAP_US = 500_000;
const CROSSFADE_EVERY = 10;

/** 4 video tracks x 50 clips of 17 s every 72 s (200 clips, ~59 min). Each clip fades from and to black (400 fades); pairs 5, 15, 25, 35, 45 of each track
 *  overlap by 0.5 s with a crossfade in force (20 crossfades), pair 0 stays plain because the first clip is the one dragged. */
function bigProject() {
  const asset = makeAsset();
  asset.probe.durationUs = 17_000_000;
  const tracks = Array.from({ length: 4 }, (_, i) => makeTrack('video', { order: i, name: `V${i + 1}` }));
  const clips = tracks.map((t) =>
    Array.from({ length: 50 }, (_, i) => makeClip({ trackId: t.id, assetId: asset.id, timelineStartUs: i * 72_000_000, sourceOutUs: 17_000_000 })),
  );
  const transitions = tracks.flatMap((t, ti) => {
    const row = clips[ti] ?? [];
    const fades = row.flatMap((c) => [
      makeTransition({ trackId: t.id, kind: 'fadeFromBlack', toClipId: c.id, durationUs: FADE_US }),
      makeTransition({ trackId: t.id, kind: 'fadeToBlack', fromClipId: c.id, durationUs: FADE_US }),
    ]);
    const crossfades = row.flatMap((from, i) => {
      const to = row[i + 1];
      if (!to || i % CROSSFADE_EVERY !== CROSSFADE_EVERY / 2) return [];
      to.timelineStartUs = from.timelineStartUs + 17_000_000 - OVERLAP_US;
      return [makeTransition({ trackId: t.id, kind: 'crossfade', fromClipId: from.id, toClipId: to.id, durationUs: OVERLAP_US })];
    });
    return [...fades, ...crossfades];
  });
  const first = clips[0]?.[0];
  return { project: makeProject({ assets: [asset], tracks, clips: clips.flat(), transitions }), first, transitionCount: transitions.length };
}

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched); // the project is dirty after the drags: a graceful close would wait for the close-guard dialog
});

/** The scene's 20 crossfades are in force (the shared rule the timeline draws from), and the X markers of the 4 tracks' first crossfade are on screen. */
async function expectCrossfadeMarkersDrawn(page: LaunchedApp['page'], project: ReturnType<typeof bigProject>['project'], pxPerSecond: number): Promise<void> {
  expect(activeCrossfadesByTo(project).size).toBe(20);
  const secondOfPair5 = 5 * 72 + 16.5 - 1; // start of the clip after pair 5, a second earlier so it is inside the window
  await page.getByTestId('timeline-scroll').evaluate((el, x) => void (el.scrollLeft = x), secondOfPair5 * pxPerSecond);
  await expect.poll(() => page.getByTestId('crossfade-marker').count()).toBeGreaterThanOrEqual(4);
  await page.getByTestId('timeline-scroll').evaluate((el) => void (el.scrollLeft = 0)); // back to the dragged clip
}

async function measureDrags(pxPerSecond: number): Promise<Samples> {
  const page = launched.page;
  const { project, first, transitionCount } = bigProject();
  if (!first) throw new Error('no clips');
  await openProject(page, project);
  await hook(page, 'timelineSetZoom', pxPerSecond);
  const clip = itemLocator(page, first.id);
  await expect(clip).toBeVisible();
  await expect(clip.locator('.timeline-fade')).toHaveCount(2); // fades are really drawn on the measured scene
  await expectCrossfadeMarkersDrawn(page, project, pxPerSecond);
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
  expect((await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { project: { transitions: unknown[] } }).project.transitions.length))).toBe(transitionCount); // no drag dropped a transition
  return samples;
}

function report(label: string, s: Samples): number[] {
  const p95s = [s.move, s.drop, s.movePaint, s.dropPaint].map((v) => percentile(v, 95));
  const [move, drop, movePaint, dropPaint] = p95s.map((v) => v.toFixed(1));
  process.stdout.write(
    `PERF fades ${label}: p95 ms: pointermove->rAF ${move} (n=${s.move.length}), pointermove->after-frame ${movePaint}, pointerup+commit->rAF ${drop} (n=${s.drop.length}), pointerup+commit->after-frame ${dropPaint}; threshold ${THRESHOLD_MS}\n`,
  );
  return p95s;
}

test('test_perf_timeline_200clips_with_fades_60min_drag_pointer_to_paint_le_100ms', async () => {
  // Arrange + Act
  const samples = await measureDrags(50);
  const p95 = report('200 clips + fades, 50 px/s', samples);
  // Assert
  expect(samples.drop.length).toBeGreaterThanOrEqual(ITERATIONS - 2);
  for (const v of p95) expect(v).toBeLessThanOrEqual(THRESHOLD_MS);
});

test('test_perf_timeline_200clips_with_fades_60min_drag_zoomed_out_2pxs_le_100ms', async () => {
  const samples = await measureDrags(2);
  const p95 = report('200 clips + fades, 2 px/s', samples);
  expect(samples.drop.length).toBeGreaterThanOrEqual(ITERATIONS - 2);
  for (const v of p95) expect(v).toBeLessThanOrEqual(THRESHOLD_MS);
});
