// beto-cli `render` and signals, through the real launcher and the real Electron on out/main/cli.js (FR-001 AC 3, plan step 9; security audit S-01).
// Needs a build: run under the out/ lock after `npm run build`. Each test gets its own TMPDIR, so a leftover folder is attributable to the run.
// The first signal cancels the job (JOB_CANCELLED, exit 130); a second one kills Electron before any JS runs (Chromium resets the handler after the
// first), so every temp file of a render lives inside the launcher's scratch folder, which the launcher removes on any exit.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setupRenderRig } from './cli-render-kit';
import type { RenderRig } from './cli-render-kit';
import { makeSigtermOnlyFfmpeg } from './cli-render-shim';
import type { SigtermOnlyFfmpeg } from './cli-render-shim';

const REPO = resolve(__dirname, '../../..');
const LAUNCHER = join(REPO, 'scripts/cli/beto-cli.mjs');
const ENTRY = join(REPO, 'out/main/cli.js');
const GAP_MS = 30; // between two signals, so the second one arrives while the first one's cancel is still winding down
const SLOW_STOP_MS = 1500; // the shim takes this long to obey SIGTERM: the wind-down lasts long enough for the second signal to land in it

let rig: RenderRig;
let shim: SigtermOnlyFfmpeg | null = null;
beforeAll(() => {
  if (!existsSync(ENTRY)) throw new Error('out/main/cli.js is missing: run `npm run build` (under the out/ lock) before this test');
  rig = setupRenderRig();
});
afterEach(() => {
  shim?.cleanup();
  shim = null;
});
afterAll(() => rig.cleanup());

const jsonLines = (text: string): Record<string, unknown>[] => text.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Record<string, unknown>);
const beto = (prefix: string): string[] => readdirSync(rig.tmpRoot).filter((n) => n.startsWith(prefix));
const env = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const { ELECTRON_RUN_AS_NODE: _drop, ...rest } = process.env;
  return { ...rest, TMPDIR: rig.tmpRoot, ...extra };
};

interface Run {
  exit: number | null;
  stdout: string;
  stderr: string;
  sent: boolean;
}
/** Starts `command args`, waits for the first progress line, then sends `signals` (the first at once, the others `gapMs` apart; gap 0 = the same tick). */
async function renderAndSignal(command: string, args: string[], signals: NodeJS.Signals[], gapMs: number, extraEnv: Record<string, string>): Promise<Run> {
  const child = spawn(command, args, { env: env(extraEnv), stdio: ['ignore', 'pipe', 'pipe'] });
  const run: Run = { exit: null, stdout: '', stderr: '', sent: false };
  child.stderr.on('data', (c: Buffer) => void (run.stderr += c.toString('utf8')));
  child.stdout.on('data', (c: Buffer) => {
    run.stdout += c.toString('utf8');
    if (run.sent || !run.stdout.includes('"type":"progress"')) return;
    run.sent = true;
    signals.forEach((signal, i) => (gapMs === 0 ? child.kill(signal) : setTimeout(() => child.kill(signal), i * gapMs)));
  });
  run.exit = await new Promise<number | null>((done) => child.once('close', (code) => done(code)));
  return run;
}
const renderArgs = (path: string, output: string): string[] => ['render', path, output, '--preset', 'vertical1080', '--quality', '0'];

describe('cliRenderSignals', () => {
  it.each(['SIGINT', 'SIGTERM'] as const)('test_cliRender_%s_cancels_and_leaves_no_part_file', async (signal) => {
    // Arrange: the 10 s fixture; the launcher gets the signal on the first progress line (Ctrl-C in a terminal, or a supervisor stopping it)
    const { path } = rig.writeProject({ seconds: 10 });
    const outDir = join(rig.dir, `${signal}-out`);
    mkdirSync(outDir);
    // Act
    const r = await renderAndSignal(process.execPath, [LAUNCHER, ...renderArgs(path, join(outDir, 'cancelled.mp4'))], [signal], 0, {});
    // Assert: 130, the last stdout line is JOB_CANCELLED, nothing of the export is left (output, .part, temp folders)
    expect(r.sent, `no progress line before the end; stdout: ${r.stdout}; stderr: ${r.stderr}`).toBe(true);
    expect(r.exit).toBe(130);
    expect(jsonLines(r.stdout).at(-1)).toEqual({ type: 'error', code: 'JOB_CANCELLED' });
    expect(readdirSync(outDir)).toEqual([]);
    expect(beto('beto-cli-')).toEqual([]);
  }, 120_000);

  it.each(['SIGINT', 'SIGTERM'] as const)('test_cliRender_first_%s_stops_an_ffmpeg_that_only_ends_on_sigterm', async (signal) => {
    // Arrange: an ffmpeg shim that survives SIGPIPE and the death of its parent: only the runner's cancelAll() (SIGTERM) can end it
    shim = makeSigtermOnlyFfmpeg();
    const { path } = rig.writeProject({ seconds: 10 });
    // Act
    const r = await renderAndSignal(process.execPath, [LAUNCHER, ...renderArgs(path, join(rig.dir, `${signal}-shim.mp4`))], [signal], 0, { BETO_FFMPEG_DIR: shim.dir });
    // Assert: the job was cancelled, and the shim is gone because it was told to stop
    expect(r.sent, `no progress line before the end; stdout: ${r.stdout}; stderr: ${r.stderr}`).toBe(true);
    expect(r.exit).toBe(130);
    expect(jsonLines(r.stdout).at(-1)).toEqual({ type: 'error', code: 'JOB_CANCELLED' });
    expect(shim.alive()).toEqual([]);
    expect(beto('beto-cli-')).toEqual([]);
  }, 60_000);

  it('test_cliRender_sighup_cancels_exits_129_and_leaves_no_beto_cli_folder', async () => {
    // Arrange: the terminal is closed while a render runs (SIGHUP to the launcher); the shim only ends on SIGTERM, so the cancel is real
    shim = makeSigtermOnlyFfmpeg();
    const { path } = rig.writeProject({ seconds: 10 });
    const outDir = join(rig.dir, 'hup-out');
    mkdirSync(outDir);
    // Act
    const r = await renderAndSignal(process.execPath, [LAUNCHER, ...renderArgs(path, join(outDir, 'hup.mp4'))], ['SIGHUP'], 0, { BETO_FFMPEG_DIR: shim.dir });
    // Assert: 129, the job was cancelled, the shim is gone, and neither the export folder nor Chromium's userData folder is left
    expect(r.sent, `no progress line before the end; stdout: ${r.stdout}; stderr: ${r.stderr}`).toBe(true);
    expect(r.exit).toBe(129);
    expect(jsonLines(r.stdout).at(-1)).toEqual({ type: 'error', code: 'JOB_CANCELLED' });
    expect(shim.alive()).toEqual([]);
    expect(readdirSync(outDir)).toEqual([]);
    expect(beto('beto-cli-')).toEqual([]);
  }, 60_000);

  // Only the shim makes this deterministic: it holds the first signal's cancel in its wind-down for SLOW_STOP_MS, so the second signal always lands
  // inside it. A real ffmpeg stops in a few ms at quality 0, and at quality 2 the race is lost or won by timing (the audit's repro saw it 4 of 4, a
  // later run of this test with real ffmpeg passed on the broken launcher): such a test can pass without testing anything.
  it.each(['SIGINT', 'SIGTERM'] as const)(`test_cliRender_second_%s_${GAP_MS}ms_later_exits_130_and_leaves_no_beto_cli_folder`, async (signal) => {
    // Arrange
    shim = makeSigtermOnlyFfmpeg(SLOW_STOP_MS);
    const { path } = rig.writeProject({ seconds: 10 });
    // Act: the second signal arrives after Chromium has reset its handler, so it ends Electron natively and no JS cleanup runs
    const r = await renderAndSignal(process.execPath, [LAUNCHER, ...renderArgs(path, join(rig.dir, `twice-${signal}.mp4`))], [signal, signal], GAP_MS, { BETO_FFMPEG_DIR: shim.dir });
    // Assert: 130 whatever Electron died of, and the export's text pictures and segments went with the launcher's scratch folder
    expect(r.sent, `no progress line before the end; stdout: ${r.stdout}; stderr: ${r.stderr}`).toBe(true);
    expect(r.exit).toBe(130);
    expect(beto('beto-cli-')).toEqual([]);
  }, 60_000);
});
