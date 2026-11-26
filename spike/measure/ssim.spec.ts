// Phase 00 step 13 (E3): same project -> preview frame (Electron canvas, 1920x1080) vs export frame (ffmpeg graph), SSIM >= 0.95
// for each of 20 fixed timeline times. Run (cwd spike/app):  npx playwright test measure/ssim.spec.ts
// Pipeline: launch app (re-writes spike/media/text/x{1,2,3}.png) -> capture 20 PNGs -> build-graph + export 20 s
//           -> extract the same frames from the mp4 -> `ffmpeg -i a.png -i b.png -lavfi ssim -f null -` -> parse "All:".
// Env: E3_PROXY=hq (1080p proxies), E3_EXPORT_NAME (default e3-20s-real), E3_OUT (default spike/measure/out/e3), E3_REUSE_EXPORT=1 skips the re-export.
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { launchApp, SPIKE_DIR } from './launch-app';

const FPS = 30;
const THRESHOLD = 0.95;
const FF = path.join(SPIKE_DIR, 'ffmpeg', 'out', 'bin', 'ffmpeg');
const EXPORT_DIR = path.join(SPIKE_DIR, 'export');
const NAME = process.env.E3_EXPORT_NAME ?? 'e3-20s-real';
const OUT = process.env.E3_OUT ?? path.join(SPIKE_DIR, 'measure', 'out', 'e3');
const MP4 = path.join(EXPORT_DIR, 'out', `${NAME}.mp4`);
// spread over: clean c1 (0, 1, 2.5), PiP c3 appears at 4 (4.5), text x1 window 0.5-6 (1, 2.5, 4.5, 5.9), gap (6.5),
// text x2 7-13 (7.5..13), crossfade 9-10 (9.1..9.9), PiP+text x3 (15..19.9), after PiP ends at 16 (16.5..)
export const TIMES_S = [0, 1, 2.5, 4.5, 5.9, 6.5, 7.5, 8.9, 9.1, 9.3, 9.5, 9.7, 9.9, 11, 13.5, 15, 16.5, 17.5, 19, 19.9];

const frameOf = (t: number) => Math.round(t * FPS); // timeline frame index; frame k covers [k/30, (k+1)/30)
const tag = (t: number) => t.toFixed(3);

function run(cmd: string, args: string[], cwd?: string) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
const md5 = (f: string) => createHash('md5').update(fs.readFileSync(f)).digest('hex');

// the same SSIM command as the phase file (All: = mean over the planes of the two decoded PNGs)
function ssimAll(a: string, b: string): { all: number; line: string } {
  const r = run(FF, ['-hide_banner', '-nostdin', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-']);
  const line = (r.stderr.split('\n').filter((l) => l.includes('SSIM')).pop() ?? '').trim();
  const m = /All:([0-9.]+)/.exec(line);
  if (r.status !== 0 || !m) throw new Error(`ssim failed (${r.status}) for ${a} vs ${b}: ${r.stderr.slice(-400)}`);
  return { all: Number(m[1]), line };
}

// frame-accurate extract. ffmpeg -ss before -i is accurate (decodes from the previous keyframe and drops frames with
// pts < ss), so ask for a time just before the frame's pts (k/30 - 1 ms) to land exactly on frame k despite rounding.
function extractAccurate(mp4: string, k: number, dest: string) {
  const ss = (k / FPS - 0.001).toFixed(4);
  const r = run(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', Math.max(0, Number(ss)).toString(), '-i', mp4, '-frames:v', '1', dest]);
  if (r.status !== 0) throw new Error(`extract t=${ss} failed: ${r.stderr}`);
}
// independent ground truth: the k-th decoded frame by index (no seeking at all)
function extractByIndex(mp4: string, k: number, dest: string) {
  const r = run(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', mp4, '-vf', `select=eq(n\\,${k})`, '-fps_mode', 'passthrough', '-frames:v', '1', dest]);
  if (r.status !== 0) throw new Error(`select n=${k} failed: ${r.stderr}`);
}

test('test_spike_export_vs_preview_20_frames_ssim_ge_095', async () => {
  // Arrange: preview frames at fixed timestamps
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  // E3_PROXY=hq: preview reads 1080-high proxies (bash spike/measure/make-1080p-proxies.sh) instead of the 720p ones
  const { app, page } = await launchApp(process.env.E3_PROXY === 'hq' ? { SPIKE_QUERY: '?proxy=hq' } : {});
  const seekInfo: { t: number; ok: boolean; ms: number }[] = [];
  try {
    await page.waitForFunction(() => (window as unknown as { spike?: unknown }).spike);
    type S = { spike: { ready: Promise<unknown>; capture: (t: number) => Promise<{ seek: { ok: boolean; ms: number }; png: string }> } };
    await page.evaluate(() => (window as unknown as S).spike.ready);
    for (const t of TIMES_S) {
      const r = await page.evaluate((x) => (window as unknown as S).spike.capture(x), t);
      fs.writeFileSync(path.join(OUT, `preview-${tag(t)}.png`), Buffer.from(r.png, 'base64'));
      seekInfo.push({ t, ok: r.seek.ok, ms: r.seek.ms });
    }
  } finally {
    await app.close();
  }
  expect.soft(seekInfo.filter((s) => !s.ok).map((s) => s.t), 'preview seeks that did not settle on the right frame').toEqual([]);

  // Act: export the identical project (text PNGs are the ones the app just wrote), then extract the same frames
  if (process.env.E3_REUSE_EXPORT !== '1') {
    const g = run('node', ['build-graph.mjs', 'project', '--repeat', '1', '--name', NAME], EXPORT_DIR);
    expect(g.status, `build-graph: ${g.stderr}`).toBe(0);
    expect(g.stderr, 'export must use the app-rendered text PNGs').toContain('text PNGs: REAL');
    const e = run('bash', [path.join(EXPORT_DIR, 'out', `${NAME}.cmd.sh`)]);
    expect(e.status, `export: ${e.stderr.slice(-600)}`).toBe(0);
  }
  const rows: { t: number; k: number; ssim: number; line: string; seekEqIndex: boolean }[] = [];
  for (const t of TIMES_S) {
    const k = frameOf(t);
    const exp = path.join(OUT, `export-${tag(t)}.png`);
    const idx = path.join(OUT, `export-idx-${tag(t)}.png`);
    extractAccurate(MP4, k, exp);
    extractByIndex(MP4, k, idx);
    const s = ssimAll(path.join(OUT, `preview-${tag(t)}.png`), exp);
    rows.push({ t, k, ssim: s.all, line: s.line, seekEqIndex: md5(exp) === md5(idx) });
  }

  // Assert + report
  const values = rows.map((r) => r.ssim);
  const min = Math.min(...values);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  for (const r of rows) console.log(`E3_FRAME t=${tag(r.t)} k=${r.k} All=${r.ssim.toFixed(6)} ${r.ssim >= THRESHOLD ? 'ok' : 'FAIL'} seek==index:${r.seekEqIndex}`);
  console.log(`E3_SUMMARY n=${rows.length} min=${min.toFixed(6)} mean=${mean.toFixed(6)} threshold>=${THRESHOLD} -> ${min >= THRESHOLD ? 'PASS' : 'FAIL'}`);
  fs.writeFileSync(path.join(SPIKE_DIR, 'measure', 'results', 'e3.json'), JSON.stringify({ when: new Date().toISOString(), threshold: THRESHOLD, min, mean, rows }, null, 2));
  expect(rows.filter((r) => !r.seekEqIndex).map((r) => r.t), 'ffmpeg -ss extract must equal the by-index frame').toEqual([]);
  expect(rows.filter((r) => r.ssim < THRESHOLD).map((r) => `${tag(r.t)}:${r.ssim.toFixed(4)}`)).toEqual([]);
});
