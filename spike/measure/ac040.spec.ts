// Phase 00 step 16 (AC-040): open a 200-clip/60-min project and drag a clip block. Run (timed => lock), cwd spike/app:
//   node ../measure/gen-200-clip-project.mjs && bash ../measure/run-locked.sh npx playwright test measure/ac040.spec.ts
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { launchApp, SPIKE_DIR } from './launch-app';

const OPEN_BASE = 3000; const DRAG_BASE = 100; const SAFETY = 1.4;
type Lat = { fromEvent: number; fromHandler: number };
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
type W = { ac040: { open: () => Promise<Record<string, number>>; reset: () => void; latencies: () => Lat[]; center: (t: number, i: number) => { x: number; y: number } } };

test('test_spike_timeline_200_clips_open_le_3s_and_drag_le_100ms', async () => {
  const { app, page } = await launchApp({ SPIKE_PAGE: 'ac040.html', SPIKE_WIN_W: '1280', SPIKE_WIN_H: '720' });
  try {
    await page.waitForFunction(() => (window as unknown as Partial<W>).ac040);
    const opens: Record<string, number>[] = [];
    for (let i = 0; i < 5; i++) opens.push(await page.evaluate(() => (window as unknown as W).ac040.open()));
    console.log('AC040_OPEN_COLD', JSON.stringify(opens[0]));
    console.log('AC040_OPEN_WARM_MS', JSON.stringify(opens.slice(1).map((o) => +o.openMs.toFixed(1))));

    // drag: block 25 of track 2, 150 pointermoves, ~600 px to the right then back (snapping against all 200 clips)
    const c = await page.evaluate(() => (window as unknown as W).ac040.center(2, 25));
    await page.evaluate(() => (window as unknown as W).ac040.reset());
    const re = await page.evaluate(() => (window as unknown as W).ac040.center(2, 25));
    await page.mouse.move(re.x, re.y);
    await page.mouse.down();
    for (let i = 1; i <= 150; i++) await page.mouse.move(re.x + (i * 4), re.y + (i % 2));
    for (let i = 150; i >= 1; i--) await page.mouse.move(re.x + (i * 4), re.y);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const lat = await page.evaluate(() => (window as unknown as W).ac040.latencies());
    const fromEvent = lat.map((l) => l.fromEvent); const fromHandler = lat.map((l) => l.fromHandler);
    const drag = { moves: lat.length, eventP50: pct(fromEvent, 0.5), eventP95: pct(fromEvent, 0.95), eventMax: Math.max(...fromEvent), handlerP50: pct(fromHandler, 0.5), handlerP95: pct(fromHandler, 0.95), handlerMax: Math.max(...fromHandler), negative: fromEvent.filter((x) => x < 0).length };
    console.log('AC040_DRAG', JSON.stringify(drag), 'start', JSON.stringify(c));
    fs.mkdirSync(path.join(SPIKE_DIR, 'measure', 'results'), { recursive: true });
    fs.writeFileSync(path.join(SPIKE_DIR, 'measure', 'results', 'ac040.json'), JSON.stringify({ when: new Date().toISOString(), opens, drag }, null, 2));
    const openMs = Math.max(...opens.map((o) => o.openMs)); // worst of 5 (a warm re-open hit a ~1.1 s outlier once)
    console.log(`AC040_SUMMARY open(cold)=${opens[0].openMs.toFixed(1)} ms, worst of 5=${openMs.toFixed(1)} ms (base <=${OPEN_BASE}, x1.4 <=${(OPEN_BASE / SAFETY).toFixed(0)}) drag p95 event->paint=${drag.eventP95.toFixed(1)} ms (base <=${DRAG_BASE}, x1.4 <=${(DRAG_BASE / SAFETY).toFixed(0)})`);
    expect.soft(openMs).toBeLessThanOrEqual(OPEN_BASE);
    expect.soft(drag.eventP95).toBeLessThanOrEqual(DRAG_BASE);
    expect(drag.moves).toBeGreaterThan(100);
  } finally {
    await app.close();
  }
});
