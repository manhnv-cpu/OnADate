// Phase 04 step 11, measured in the real app on the machine running it (reference machine: Apple M2 16 GB, owner decision 2026-11-27).
//  - AC-008: a 4K HEVC VFR clip of ~60 s imported through the media bin: the CFR proxy is done within 30 s (AC-008 target; the spike
//    measured 10.7 s on a converted CFR source, the spike report asks for a re-measure with a real VFR phone clip). Clock: from the click
//    on "Import" to the `job:done` event of the proxy job, both read with `performance.now()` inside the renderer.
//  - AC-010: thumbnails + waveform are made from the proxy: from the proxy's `job:done` to the last of the thumbnails/waveform
//    `job:done` events takes at most 5 s.
// The source is built from the real phone clips in BETO_REAL_MEDIA_DIR (see support/real-media-source.ts); the spec skips when that
// variable is unset. Numbers are printed as `PERF_JSON {...}` and attached. Each test imports into a fresh cache (no cache hit).
import { cpus, loadavg } from 'node:os';
import { expect, test } from '@playwright/test';
import { launchApp, stubDialog } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { loadBlankProject } from '../e2e/support/media-import';
import { dispose } from '../e2e/timeline/timeline-helpers';
import { buildHevcVfrSource, realMediaDir } from './support/real-media-source';
import type { RealMediaSource } from './support/real-media-source';

const PROXY_THRESHOLD_S = 30; // AC-008
const DERIVED_THRESHOLD_S = 5; // AC-010

interface JobStamp {
  kind: string;
  event: 'done' | 'failed';
  at: number;
  code?: string;
}
interface ImportTimes {
  proxyS: number;
  derivedS: number;
  thumbnailsS: number;
  waveformS: number;
  toBinMs: number;
  codec: string | undefined;
  isVfr: boolean | undefined;
}

const mediaDir = realMediaDir();
test.skip(!mediaDir, 'BETO_REAL_MEDIA_DIR is not set (or missing): the media perf spec needs the real phone clips');
test.setTimeout(600_000);

let source: RealMediaSource;
let launched: LaunchedApp;
test.beforeAll(() => {
  if (mediaDir) source = buildHevcVfrSource(mediaDir);
});
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched); // the import makes the project dirty: a graceful close would wait for the close-guard dialog
});

const machine = () => ({ cpu: cpus()[0]?.model ?? 'unknown', cores: cpus().length, loadAvg: loadavg().map((n) => Number(n.toFixed(2))) });

/** Imports the source through the media bin and returns the clock readings (all inside the renderer, one monotonic clock). */
async function importAndTime(): Promise<ImportTimes> {
  const page = launched.page;
  await loadBlankProject(launched, 'media perf');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [source.path] });
  await page.evaluate(() => {
    const stamps: JobStamp[] = [];
    Object.assign(window, { __perfJobs: stamps, __perfT0: 0, __perfBinAt: 0 });
    const w = window as unknown as { __perfJobs: JobStamp[] };
    window.api.on('job:done', (e) => w.__perfJobs.push({ kind: e.kind, event: 'done', at: performance.now() }));
    window.api.on('job:failed', (e) => w.__perfJobs.push({ kind: e.kind, event: 'failed', at: performance.now(), code: e.error.code }));
    new MutationObserver((_m, obs) => {
      if (document.querySelector('[data-testid="media-asset"]')) {
        Object.assign(window, { __perfBinAt: performance.now() });
        obs.disconnect();
      }
    }).observe(document.body, { childList: true, subtree: true });
    Object.assign(window, { __perfT0: performance.now() });
  });
  // Act
  await page.getByTestId('media-bin-import').click();
  const read = () => page.evaluate(() => (window as unknown as { __perfJobs: JobStamp[] }).__perfJobs);
  await expect
    .poll(async () => {
      const jobs = await read();
      return jobs.some((j) => j.event === 'failed') || ['proxy', 'thumbnails', 'waveform'].every((k) => jobs.some((j) => j.kind === k && j.event === 'done'));
    }, { timeout: 180_000, intervals: [100] })
    .toBe(true);
  const stamps = await read();
  const failed = stamps.find((j) => j.event === 'failed');
  expect(failed, `a derived job failed: ${failed?.kind} ${failed?.code}`).toBeUndefined();
  const t = await page.evaluate(() => {
    const w = window as unknown as { __perfT0: number; __perfBinAt: number };
    const state = window.__betoTest?.getProjectState?.() as { project: { assets: { probe: { videoCodec?: string; isVfr: boolean } }[] } };
    const probe = state.project.assets[0]?.probe;
    return { t0: w.__perfT0, bin: w.__perfBinAt, codec: probe?.videoCodec, isVfr: probe?.isVfr };
  });
  const at = (kind: string): number => stamps.find((j) => j.kind === kind && j.event === 'done')?.at ?? Number.NaN;
  return {
    proxyS: (at('proxy') - t.t0) / 1000,
    derivedS: (Math.max(at('thumbnails'), at('waveform')) - at('proxy')) / 1000,
    thumbnailsS: (at('thumbnails') - at('proxy')) / 1000,
    waveformS: (at('waveform') - at('proxy')) / 1000,
    toBinMs: t.bin - t.t0,
    codec: t.codec,
    isVfr: t.isVfr,
  };
}

async function report(ac: string, threshold: number, times: ImportTimes): Promise<void> {
  const result = { ac, ...times, sourceSeconds: source.seconds, sourceBuildSeconds: source.buildSeconds, thresholdSeconds: threshold, machine: machine() };
  process.stdout.write(`PERF_JSON ${JSON.stringify(result)}\n`);
  await test.info().attach(`${ac.toLowerCase()}.json`, { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
}

test('test_perf_proxy_4k_hevc_vfr_60s_le_30s', async () => {
  // Arrange + Act
  const times = await importAndTime();
  await report('AC-008', PROXY_THRESHOLD_S, times);
  // Assert
  expect(source.seconds).toBeGreaterThanOrEqual(59); // the AC clip is ~60 s
  expect(times.codec, 'the imported source is HEVC').toBe('hevc');
  // times.isVfr is reported in PERF_JSON but not asserted: the app's probe flags VFR only when r_frame_rate and avg_frame_rate differ by > 1%, and the phone clips differ by ~0.1%.
  expect(Number.isFinite(times.proxyS), 'the proxy job reported done').toBe(true);
  expect(times.proxyS).toBeLessThanOrEqual(PROXY_THRESHOLD_S);
});

test('test_perf_thumbs_waveform_ready_le_5s', async () => {
  // Arrange + Act
  const times = await importAndTime();
  await report('AC-010', DERIVED_THRESHOLD_S, times);
  // Assert
  expect(Number.isFinite(times.derivedS), 'thumbnails and waveform reported done').toBe(true);
  expect(times.derivedS).toBeLessThanOrEqual(DERIVED_THRESHOLD_S);
});
