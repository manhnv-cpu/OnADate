// T-109 FR-001 golden recipe: `beto-cli render` writes the same picture as the app's export dialog for the same project, preset, quality and
// burn-in choice (SSIM >= 0.98 over 20 frames; the AC's own floor is 0.95), the durations agree, and no command ever shows a window.
// App side: the real app imports the fixture, loads the recipe, exports through the dialog. CLI side: the real launcher on the same project file,
// started while that app is still open. One run serves every test below. Needs the build `npm run test:golden` makes (BETO_TEST_HOOKS=1: the
// CLI then prints a `{"type":"diag",...}` window count on stderr).
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../src/shared/time';
import { timelineDurationUs } from '../../src/shared/project/timeline-index';
import type { ProjectV1 } from '../../src/shared/project/project-types';
import { startExport } from '../e2e/export/export-helpers';
import { waitForExportOutcome } from '../e2e/integration/integration-helpers';
import { closeApp, launchApp, REPO_ROOT } from '../e2e/support/launch-app';
import type { LaunchedApp } from '../e2e/support/launch-app';
import { loadCleanProject } from '../e2e/support/media-import';
import { importWithProxies, loadComposition } from '../e2e/preview/preview-helpers';
import { disposeApp } from '../e2e/project/project-helpers';
import { buildCliGoldenRecipe } from '../unit/main/cli/cli-golden-recipe';
import { evenSampleTimesUs, extractFrame, probeDurationUs, ssimOf } from './golden-frames';
import { INK_ABSENT_MAX, INK_PRESENT_MIN, SUBTITLE_Y, TEXT_INK_VERTICAL, inkOf, lumaMean } from './text-subtitle-pixels';

const FIXTURE = 'coded-1080p30-h264-10s.mp4';
const LAUNCHER = join(REPO_ROOT, 'scripts/cli/beto-cli.mjs');
const MIN_SSIM = 0.98; // FR-001 AC floor 0.95; same floor as the text and subtitle golden cases (owner Q1=A, 2026-12-01)
const SAMPLES = 20;
const SUBTITLE_MEAN_GAIN = 3; // a cue on screen lifts the mean luma (0-255) of the subtitle row band by at least this much over the same band without one
const ARTIFACTS = join(REPO_ROOT, 'golden-artifacts', 'cli-render');
const FRAME = (k: number): number => frameToUs(k, 30);

interface Cli {
  status: number | null;
  stdout: string;
  stderr: string;
}
const cli = (...args: string[]): Cli => {
  const { ELECTRON_RUN_AS_NODE: _drop, ...env } = process.env;
  const r = spawnSync(process.execPath, [LAUNCHER, ...args], { encoding: 'utf8', env, timeout: 150_000, cwd: REPO_ROOT });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const lines = (text: string): Record<string, unknown>[] => text.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Record<string, unknown>);
const diagOf = (r: Cli): { windowsCreated: number; visibleWindows: number } => {
  const d = lines(r.stderr).find((l) => l.type === 'diag');
  if (!d) throw new Error('no diag line on stderr: this run needs a build made with BETO_TEST_HOOKS=1 (npm run test:golden)');
  return { windowsCreated: Number(d.windowsCreated), visibleWindows: Number(d.visibleWindows) };
};

interface Run {
  dir: string;
  project: ProjectV1;
  projectPath: string;
  appMp4: string;
  cliMp4: string;
  render: Cli;
}
let memo: Promise<Run> | null = null;
const golden = (): Promise<Run> => (memo ??= produce());

async function produce(): Promise<Run> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-golden-')));
  const launched = await launchApp();
  let failed = true;
  try {
    const { page } = launched;
    const assets = await importWithProxies(launched, [FIXTURE]);
    const clip = assets.get(FIXTURE);
    if (!clip) throw new Error('fixture not imported');
    const project = await loadComposition(page, buildCliGoldenRecipe({ clip }));
    // the app's export, through the dialog: 1080x1920, quality "Vừa" (= 1), burn-in on
    const appMp4 = join(dir, 'app.mp4');
    await page.getByRole('button', { name: 'Xuất video' }).click();
    await page.getByRole('radio', { name: /1080x1920/ }).check();
    await page.getByTestId('export-dialog').getByRole('radio', { name: 'Vừa' }).check();
    await page.getByRole('checkbox', { name: 'Ghi phụ đề vào video' }).setChecked(true);
    await startExport(launched, appMp4);
    await waitForExportOutcome(page, 150_000);
    // the CLI's render of the same project file, while the app is still open (its own userData and temp folder: no clash)
    const projectPath = join(dir, 'recipe.beto.json');
    writeFileSync(projectPath, JSON.stringify(project));
    const cliMp4 = join(dir, 'cli.mp4');
    const render = cli('render', projectPath, cliMp4, '--preset', 'vertical1080', '--quality', '1', '--burn-subtitles');
    failed = false;
    return { dir, project, projectPath, appMp4, cliMp4, render };
  } finally {
    if (failed) rmSync(dir, { recursive: true, force: true });
    await shutDown(launched, failed);
  }
}

/** A graceful close (after a clean project is loaded, so no "unsaved changes" guard waits); killed when it does not finish in 20 s or the run failed. */
async function shutDown(launched: LaunchedApp, failed: boolean): Promise<void> {
  if (!failed) {
    await loadCleanProject(launched.page);
    const closed = closeApp(launched).then(() => true, () => false);
    const timeout = new Promise<boolean>((done) => setTimeout(() => done(false), 20_000));
    if (await Promise.race([closed, timeout])) return;
  }
  await disposeApp(launched);
}

test.afterAll(async () => {
  if (memo) await memo.then((r) => rmSync(r.dir, { recursive: true, force: true })).catch(() => undefined);
});

test.describe('FR-001 beto-cli render', () => {
  test('test_cliGolden_render_matches_app_export_min_ssim_0_98', { tag: '@media' }, async () => {
    // Arrange
    const r = await golden();
    expect(r.render.status, `render stdout (tail): ${r.render.stdout.slice(-600)}; stderr: ${r.render.stderr}`).toBe(0);
    expect(lines(r.render.stdout).at(-1)).toEqual({ type: 'done', outputPath: r.cliMp4 });
    const times = evenSampleTimesUs(timelineDurationUs(r.project), SAMPLES, 30);
    mkdirSync(ARTIFACTS, { recursive: true });
    // Act: the same 20 frames of both files, SSIM of each pair
    const ssims: { k: number; ssim: number }[] = [];
    for (const tUs of times) {
      const [appPng, cliPng] = [join(r.dir, `app-${tUs}.png`), join(r.dir, `cli-${tUs}.png`)];
      await extractFrame(r.appMp4, tUs, 30, appPng);
      await extractFrame(r.cliMp4, tUs, 30, cliPng);
      ssims.push({ k: Math.round(tUs / FRAME(1)), ssim: await ssimOf(appPng, cliPng) });
      copyFileSync(appPng, join(ARTIFACTS, `frame-${tUs}-app.png`));
      copyFileSync(cliPng, join(ARTIFACTS, `frame-${tUs}-cli.png`));
    }
    // Assert
    const min = Math.min(...ssims.map((s) => s.ssim));
    process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'cli-render-vs-app', min, frames: ssims.map((s) => `${s.k}:${s.ssim.toFixed(4)}`).join(' '), artifactsDir: ARTIFACTS })}\n`);
    expect(ssims).toHaveLength(SAMPLES);
    expect(min, `per-frame SSIM (frame:ssim): ${ssims.map((s) => `${s.k}:${s.ssim.toFixed(4)}`).join(' ')}; pairs in ${ARTIFACTS}`).toBeGreaterThanOrEqual(MIN_SSIM);
  });

  test('test_cliGolden_render_shows_text_and_subtitles_where_the_project_says', { tag: '@media' }, async () => {
    // SSIM alone passes a text that is missing on both sides, so look at the CLI's own frames: frame 90 (3.0 s) has the overlay and cue 2, 150 (5.0 s)
    // neither, 210 (7.0 s) cue 3. The overlay sits on the video (dark outline pixels); the subtitle sits at 0.9, in the black bar of the 9:16 frame
    // under a 16:9 clip, so it shows as white glyphs on the bar (its row band gets brighter than the same band without a cue).
    const r = await golden();
    const frame = async (k: number): Promise<string> => {
      const png = join(r.dir, `ink-${k}.png`);
      await extractFrame(r.cliMp4, FRAME(k), 30, png);
      return png;
    };
    const subtitleBand = { fromY: SUBTITLE_Y - 0.05, toY: SUBTITLE_Y + 0.05 };
    const [with2, none, with3] = [await frame(90), await frame(150), await frame(210)];
    expect(inkOf(with2, TEXT_INK_VERTICAL.scan).dark).toBeGreaterThanOrEqual(INK_PRESENT_MIN);
    expect(inkOf(none, TEXT_INK_VERTICAL.scan).dark).toBeLessThanOrEqual(INK_ABSENT_MAX);
    const [bare, cue2, cue3] = [lumaMean(none, subtitleBand), lumaMean(with2, subtitleBand), lumaMean(with3, subtitleBand)];
    process.stdout.write(`GOLDEN_JSON ${JSON.stringify({ case: 'cli-render-subtitle-band-mean-luma', noCue: bare, cue2, cue3 })}\n`);
    expect(cue2 - bare).toBeGreaterThanOrEqual(SUBTITLE_MEAN_GAIN);
    expect(cue3 - bare).toBeGreaterThanOrEqual(SUBTITLE_MEAN_GAIN);
  });

  test('test_cliGolden_render_duration_equals_app_export', { tag: '@media' }, async () => {
    const r = await golden();
    const [app, mine] = [await probeDurationUs(r.appMp4), await probeDurationUs(r.cliMp4)];
    expect(Math.abs(app - mine), `app ${app} us, cli ${mine} us`).toBeLessThanOrEqual(FRAME(1));
  });

  test('test_cliGolden_validate_recipe_exit_0_and_overlap_exit_1_with_entityId', { tag: '@media' }, async () => {
    // Arrange: the recipe, and a copy whose third clip also sits on the first
    const r = await golden();
    const [first, , third] = r.project.clips;
    if (!first || !third) throw new Error('recipe has no clips');
    const overlapPath = join(r.dir, 'overlap.beto.json');
    writeFileSync(overlapPath, JSON.stringify({ ...r.project, clips: r.project.clips.map((c) => (c.id === third.id ? { ...c, timelineStartUs: first.timelineStartUs + 1_000_000 } : c)) }));
    // Act
    const good = cli('validate', r.projectPath);
    const bad = cli('validate', overlapPath);
    // Assert
    expect(good.status).toBe(0);
    expect(lines(good.stdout)).toEqual([{ ok: true, errors: [] }]);
    expect(bad.status).toBe(1);
    const errors = (lines(bad.stdout)[0]?.errors ?? []) as { code: string; entityId: string | null; path: string }[];
    const overlap = errors.find((e) => e.code === 'CLIP_OVERLAP');
    expect(overlap, JSON.stringify(errors)).toBeDefined();
    expect(r.project.clips.map((c) => c.id)).toContain(overlap?.entityId);
    expect(overlap?.path).toMatch(/^\/clips\/\d+/);
  });

  test('test_cliGolden_no_visible_window_for_any_command', { tag: '@media' }, async () => {
    // Arrange: a text-free copy of the recipe (clips only), and a new project for import
    const r = await golden();
    const plain = join(r.dir, 'plain.beto.json');
    writeFileSync(plain, JSON.stringify({ ...r.project, textOverlays: [], subtitleCues: [], tracks: r.project.tracks.filter((t) => t.kind === 'video') }));
    const imported = join(r.dir, 'imported.beto.json');
    const media = join(REPO_ROOT, 'tests/fixtures/media/generated', FIXTURE);
    // Act
    const runs = {
      capabilities: cli('capabilities'),
      validate: cli('validate', r.projectPath),
      import: cli('import', media, '--project', imported, '--aspect', '9:16'),
      renderNoText: cli('render', plain, join(r.dir, 'plain.mp4'), '--preset', 'vertical1080', '--quality', '0'),
    };
    // Assert: no window at all for the four commands; the render with text made the hidden one, never shown
    for (const [name, run] of Object.entries(runs)) expect({ name, status: run.status, ...diagOf(run) }, run.stderr).toEqual({ name, status: 0, windowsCreated: 0, visibleWindows: 0 });
    expect(diagOf((await golden()).render)).toEqual({ windowsCreated: 1, visibleWindows: 0 });
  });
});
