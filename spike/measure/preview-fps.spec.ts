// Phase 00 step 9 (E1): 2 tracks (3 clips) + 3 text layers + 1 crossfade + music, 60 s timeline time.
// Run (timed => take the lock): bash spike/measure/run-locked.sh npx playwright test measure/preview-fps.spec.ts   (cwd spike/app)
//
// Method (see report): content is 30 fps. Frame "slot" k = floor(T*30). A slot counts as presented when at least one rAF in
// the slot saw every active <video> showing a frame within [-1,+2] frames of the audio-clock position (rVFC mediaTime).
// drop% = 1 - okSlots/expectedSlots. The x1.4 safety factor is checked by a stress run at 1.4x playback speed (42 slots/s,
// decode + composite + audio all at 1.4x): it must still drop <= 5%/1.4. renderOnly = vsync-free composite throughput.
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { launchApp, SPIKE_DIR } from './launch-app';

const SAFETY = 1.4;
const BASE_DROP = 5;
type Run = { presentedFps: number; dropPct: number; rafHz: number; expectedFps: number; frameLossPct: number; drawnFps: number; rafAt30HzPct: number };
const resultsDir = path.join(SPIKE_DIR, 'measure', 'results');

test('test_spike_preview_2tracks_3text_crossfade_60s_fps_ge_30_drop_le_5pct', async () => {
  fs.mkdirSync(resultsDir, { recursive: true });
  const { app, page } = await launchApp();
  try {
    await page.waitForFunction(() => (window as unknown as { spike?: unknown }).spike);
    const info = await page.evaluate(() => (window as unknown as { spike: { ready: Promise<unknown> } }).spike.ready);
    console.log('E1_READY', JSON.stringify(info));

    // warm-up (not counted): 6 s of playback so shader/decoder/audio paths are hot
    await page.evaluate(() => (window as unknown as { spike: { runPlayback: (o: object) => Promise<unknown> } }).spike.runPlayback({ rate: 1, timelineSec: 6 }));

    const run1 = (await page.evaluate(() => (window as unknown as { spike: { runPlayback: (o: object) => Promise<unknown> } }).spike.runPlayback({ rate: 1, timelineSec: 60 }))) as Run;
    console.log('E1_RUN_1.0x', JSON.stringify(run1));
    const run14 = (await page.evaluate(() => (window as unknown as { spike: { runPlayback: (o: object) => Promise<unknown> } }).spike.runPlayback({ rate: 1.4, timelineSec: 60 }))) as Run;
    console.log('E1_RUN_1.4x', JSON.stringify(run14));
    // vsync-free composite throughput, run last (a 5 s flood right before the 1.0x run coincided with 300+ ms startup stalls)
    const render = await page.evaluate(() => (window as unknown as { spike: { renderOnly: (s: number) => Promise<unknown> } }).spike.renderOnly(5));
    console.log('E1_RENDER_ONLY', JSON.stringify(render));
    fs.writeFileSync(path.join(resultsDir, 'e1.json'), JSON.stringify({ when: new Date().toISOString(), render, run1, run14 }, null, 2));

    // primary metric = frameLossPct (content frames that never reached the canvas); slot% (A/V-strict, aliasing-prone) is printed too
    const base = run1.frameLossPct <= BASE_DROP && run1.drawnFps >= 30 * (1 - BASE_DROP / 100);
    const margin = run14.frameLossPct <= BASE_DROP / SAFETY && run14.drawnFps >= 30 * SAFETY * (1 - BASE_DROP / SAFETY / 100);
    console.log(`E1_SUMMARY base(1.0x): drawnFps=${run1.drawnFps.toFixed(2)}/30 frameLoss=${run1.frameLossPct.toFixed(2)}% (<=5) slotDrop=${run1.dropPct.toFixed(2)}% rafHz=${run1.rafHz.toFixed(1)} raf30Hz=${run1.rafAt30HzPct.toFixed(0)}% -> ${base ? 'PASS' : 'FAIL'}`);
    console.log(`E1_SUMMARY x1.4 (1.4x speed): drawnFps=${run14.drawnFps.toFixed(2)}/42 frameLoss=${run14.frameLossPct.toFixed(2)}% (<=${(BASE_DROP / SAFETY).toFixed(2)}) slotDrop=${run14.dropPct.toFixed(2)}% rafHz=${run14.rafHz.toFixed(1)} -> ${margin ? 'PASS' : 'FAIL'}`);
    expect.soft(run1.frameLossPct, 'frame loss % at 1.0x').toBeLessThanOrEqual(BASE_DROP);
    expect.soft(run1.drawnFps, 'drawn fps at 1.0x').toBeGreaterThanOrEqual(30 * (1 - BASE_DROP / 100));
    expect.soft(run14.frameLossPct, 'frame loss % at 1.4x speed').toBeLessThanOrEqual(BASE_DROP / SAFETY);
  } finally {
    await app.close();
  }
});
