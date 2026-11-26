// Phase 00 step 10 (E2): 50 random seeks (seeded), measured from the seek command to "all active <video> present the
// right frame (rVFC) + frame drawn + next rAF (painted)". Run (timed => lock):
//   bash spike/measure/run-locked.sh npx playwright test measure/seek.spec.ts      (cwd spike/app)
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { launchApp, SPIKE_DIR } from './launch-app';

const BASE_MS = 200;
const SAFETY = 1.4;
type Seek = { T: number; ms: number; msToFrames: number; ok: boolean };
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

test('test_spike_preview_50_random_seeks_p95_le_200ms', async () => {
  const { app, page } = await launchApp();
  try {
    await page.waitForFunction(() => (window as unknown as { spike?: unknown }).spike);
    await page.evaluate(() => (window as unknown as { spike: { ready: Promise<unknown> } }).spike.ready);
    type S = { spike: { randomSeeks: (n: number, seed: number) => Promise<Seek[]> } };
    await page.evaluate(() => (window as unknown as S).spike.randomSeeks(5, 7)); // warm-up, not counted
    const seeks = await page.evaluate(() => (window as unknown as S).spike.randomSeeks(50, 42));
    const ms = seeks.map((s) => s.ms);
    const toFrames = seeks.map((s) => s.msToFrames);
    const stats = { n: seeks.length, notOk: seeks.filter((s) => !s.ok).length, p50: pct(ms, 0.5), p95: pct(ms, 0.95), max: Math.max(...ms), mean: ms.reduce((a, b) => a + b, 0) / ms.length, toFramesP50: pct(toFrames, 0.5), toFramesP95: pct(toFrames, 0.95) };
    fs.mkdirSync(path.join(SPIKE_DIR, 'measure', 'results'), { recursive: true });
    fs.writeFileSync(path.join(SPIKE_DIR, 'measure', 'results', 'e2.json'), JSON.stringify({ when: new Date().toISOString(), stats, seeks }, null, 2));
    console.log('E2_STATS', JSON.stringify(stats));
    console.log(`E2_SUMMARY p50=${stats.p50.toFixed(1)} ms p95=${stats.p95.toFixed(1)} ms max=${stats.max.toFixed(1)} ms (base <= ${BASE_MS}, x1.4 <= ${(BASE_MS / SAFETY).toFixed(0)}) -> base ${stats.p95 <= BASE_MS ? 'PASS' : 'FAIL'} / x1.4 ${stats.p95 <= BASE_MS / SAFETY ? 'PASS' : 'FAIL'}`);
    expect.soft(stats.notOk, 'seeks that timed out waiting for a frame').toBe(0);
    expect(stats.p95).toBeLessThanOrEqual(BASE_MS);
  } finally {
    await app.close();
  }
});
