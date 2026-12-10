// AC-040 (drag part, owned by the timeline phase): with 200 clips over ~60 minutes, a drag answers within 100 ms (p95).
// Measured inside the page: `performance.now()` at a capture-phase `pointermove` (before any app handler) to the first
// `requestAnimationFrame` callback after it, i.e. after the handler wrote the preview. The drop is measured the same way from
// `pointerup`, which includes the store command, the constraint check and the React re-render of the committed project.
// A second, stricter reading adds a macrotask after that frame callback (`setTimeout 0` inside the rAF), which runs after
// the frame was produced; the threshold applies to both readings. Neither is a compositor/GPU presentation timestamp.
// AC-040 (open part, P14): the same 200-clip project is written to disk and opened through the real UI ("Mở" -> dialog:openProject ->
// project:open). The clock starts at the capture-phase click on "Mở" (before any app handler) and stops one animation frame after the
// first clip of every track is in the DOM with a non-zero width ("drawn"). The timeline only mounts the clips inside the viewport, so
// that is the visible set at the default zoom. Threshold <= 3 s (NFR-012, spike report: kept as is).
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp, stubDialog } from '../e2e/support/launch-app';
import { fixturePath } from '../e2e/support/media-import';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { dispose, dragBy, hook, itemLocator, openProject } from '../e2e/timeline/timeline-helpers';
import { makeAsset, makeClip, makeProject, makeTrack } from '../support/project-builder';

const THRESHOLD_MS = 100; // fixed in P00; AC-040
const ITERATIONS = 50;
const OPEN_THRESHOLD_MS = 3000; // AC-040 open, NFR-012
const OPEN_SAMPLES = 5;
const OPEN_GIVE_UP_MS = 20_000;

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
function bigProject(mediaPath?: string) {
  const asset = makeAsset(mediaPath === undefined ? undefined : { originalPath: mediaPath });
  asset.probe.durationUs = 17_000_000;
  asset.fingerprint.durationUs = 17_000_000;
  const tracks = Array.from({ length: 4 }, (_, i) => makeTrack('video', { order: i, name: `V${i + 1}` }));
  const clips = tracks.flatMap((t) => Array.from({ length: 50 }, (_, i) => makeClip({ trackId: t.id, assetId: asset.id, timelineStartUs: i * 72_000_000, sourceOutUs: 17_000_000 })));
  return { project: makeProject({ name: 'perf 200 clips', assets: [asset], tracks, clips }), first: clips[0], firstOfEachTrack: tracks.map((t) => clips.find((c) => c.trackId === t.id)?.id ?? '') };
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

/** Arms a one-shot listener: at the next click (capture phase) the clock starts; resolves with ms until every clip in `ids` is drawn + one frame (-1: gave up). */
async function armOpenClock(page: Page, ids: string[]): Promise<void> {
  await page.evaluate(
    ([clipIds, giveUpMs]) => {
      const w = window as unknown as { __open: Promise<number> };
      w.__open = new Promise<number>((resolve) => {
        document.addEventListener(
          'click',
          () => {
            const t0 = performance.now();
            const drawn = (): boolean =>
              (clipIds as string[]).every((id) => {
                const el = document.querySelector(`[data-testid="timeline-item"][data-item-id="${id}"]`);
                return el !== null && el.getBoundingClientRect().width > 0;
              });
            const tick = (): void => {
              if (performance.now() - t0 > (giveUpMs as number)) return resolve(-1);
              if (drawn()) return void requestAnimationFrame(() => resolve(performance.now() - t0));
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          },
          { capture: true, once: true },
        );
      });
    },
    [ids, OPEN_GIVE_UP_MS] as const,
  );
}

test('test_perf_project_open_200clips_60min_ready_le_3s', async () => {
  // Arrange: OPEN_SAMPLES copies of the 200-clip project (fresh clip ids each, so "drawn" cannot be a leftover of the previous open)
  const page = launched.page;
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  const samples: number[] = [];
  for (let i = 0; i < OPEN_SAMPLES; i++) {
    const { project, firstOfEachTrack } = bigProject(fixturePath('coded-1080p30-h264-10s.mp4'));
    expect(project.clips).toHaveLength(200);
    const file = join(work, `big-${i}.beto.json`);
    writeFileSync(file, JSON.stringify(project));
    await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [file] });
    await armOpenClock(page, firstOfEachTrack);
    // Act: sample 0 is the cold open from the start screen, the others open over a loaded project through the toolbar
    const button = i === 0 ? page.getByRole('dialog', { name: 'Màn hình bắt đầu' }).getByRole('button', { name: 'Mở', exact: true }) : page.getByRole('toolbar').getByRole('button', { name: 'Mở', exact: true });
    await button.click();
    samples.push(await page.evaluate(() => (window as unknown as { __open: Promise<number> }).__open));
    expect(await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { project: { id: string; clips: unknown[] } }).project.clips.length)).toBe(200);
  }
  // Assert
  const sorted = [...samples].sort((a, b) => a - b);
  process.stdout.write(`PERF_JSON ${JSON.stringify({ ac: 'AC-040-open', samplesMs: samples.map((v) => Number(v.toFixed(1))), coldMs: Number((samples[0] ?? Number.NaN).toFixed(1)), maxMs: sorted[sorted.length - 1], thresholdMs: OPEN_THRESHOLD_MS })}\n`);
  for (const v of samples) {
    expect(v, 'the timeline never finished drawing').toBeGreaterThan(0);
    expect(v).toBeLessThanOrEqual(OPEN_THRESHOLD_MS);
  }
});
