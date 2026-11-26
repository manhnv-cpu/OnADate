// Phase 00 step 7: spike-media:// must honour HTTP Range (206) so <video> can seek.
import { test, expect } from '@playwright/test';
import { launchApp } from './launch-app';

for (const mode of ['manual', 'net']) {
  test.describe(`range mode=${mode}`, () => {
    // Finding (step 7 fallback): net.fetch(file://) answers 200 and ignores Range, so <video> seek breaks.
    // The net-mode tests are therefore expected to FAIL; they document why the manual 206 handler is required.
    test.beforeEach(() => { if (mode === 'net') test.fail(true, 'net.fetch(file://) ignores Range (200, no Content-Range)'); });
    test(`test_spike_protocol_range_request_returns_206_partial_body [${mode}]`, async () => {
      // Arrange
      const { app, page } = await launchApp({ SPIKE_RANGE_MODE: mode, SPIKE_PAGE: 'protocol-test.html' });
      try {
        // Act
        const r = await page.evaluate(async () => {
          const res = await fetch('spike-media://local/media/proxies/IMG_8884.mp4', { headers: { Range: 'bytes=0-99' } });
          const buf = await res.arrayBuffer();
          return { status: res.status, bytes: buf.byteLength, contentRange: res.headers.get('content-range') };
        });
        // Assert
        console.log(`RANGE_RESULT mode=${mode} ${JSON.stringify(r)}`);
        expect(r.status).toBe(206);
        expect(r.bytes).toBe(100);
        expect(r.contentRange).toMatch(/^bytes 0-99\/\d+$/);
      } finally {
        await app.close();
      }
    });

    test(`test_spike_protocol_video_seek_uses_range_and_reaches_target [${mode}]`, async () => {
      // Arrange
      const { app, page } = await launchApp({ SPIKE_RANGE_MODE: mode, SPIKE_PAGE: 'protocol-test.html' });
      try {
        // Act: a real <video> seeks into the middle of the file
        const r = await page.evaluate(async () => {
          const v = document.createElement('video');
          v.muted = true; v.preload = 'auto'; v.src = 'spike-media://local/media/proxies/IMG_8884.mp4';
          await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('video error ' + v.error?.code)); });
          const t0 = performance.now();
          v.currentTime = 12.5;
          await new Promise<void>((res) => { v.onseeked = () => res(); });
          return { ms: performance.now() - t0, currentTime: v.currentTime, readyState: v.readyState, duration: v.duration };
        });
        const log = await app.evaluate(() => (globalThis as unknown as { __rangeLog: unknown[] }).__rangeLog);
        // Assert
        console.log(`SEEK_RESULT mode=${mode} ${JSON.stringify(r)} rangeRequests=${log.length}`);
        expect(Math.abs(r.currentTime - 12.5)).toBeLessThan(0.05);
        expect(r.readyState).toBeGreaterThanOrEqual(2);
        expect(log.length).toBeGreaterThan(0);
      } finally {
        await app.close();
      }
    });

    test(`test_spike_protocol_unsatisfiable_range_returns_416 [${mode}]`, async () => {
      const { app, page } = await launchApp({ SPIKE_RANGE_MODE: mode, SPIKE_PAGE: 'protocol-test.html' });
      try {
        const status = await page.evaluate(async () => {
          const res = await fetch('spike-media://local/media/music.m4a', { headers: { Range: 'bytes=999999999-' } });
          return res.status;
        });
        console.log(`RANGE416_RESULT mode=${mode} status=${status}`);
        expect(status).toBe(416);
      } finally {
        await app.close();
      }
    });
  });
}
