// T-087 review helper (kept by T-089, off by default): captures screenshots only, asserts nothing about the design. Not a regression test.
// Runs only with BETO_UI_SCREENS=1 and BETO_UI_SCREENS_DIR=<ABSOLUTE output folder>; in the normal suite every test here is skipped.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../support/project-builder';
import { launchApp, stubDialog } from './support/launch-app';
import type { LaunchedApp } from './support/launch-app';
import { createViaUi, disposeApp, toolbarButton } from './project/project-helpers';
import { importFixtureAssets } from './export/export-helpers';
import { hook, itemLocator, makeScene, openProject } from './timeline/timeline-helpers';

const SHOTS = process.env.BETO_UI_SCREENS_DIR ?? '';
const ENABLED = process.env.BETO_UI_SCREENS === '1' && isAbsolute(SHOTS); // a relative dir would write into the cwd (the repo)
const US = 1_000_000;
const sizes: Record<string, string> = {};
let launched: LaunchedApp;

test.skip(!ENABLED, 'screenshot helper: set BETO_UI_SCREENS=1 and BETO_UI_SCREENS_DIR=<absolute folder> (a relative path is refused)');
test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => {
  await disposeApp(launched);
  writeFileSync(join(SHOTS, `sizes-${Date.now()}.json`), JSON.stringify(sizes, null, 2));
});

async function resize(width: number, height: number): Promise<void> {
  const { app, page } = launched;
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]?.setContentSize(w ?? 0, h ?? 0), [width, height]);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
  await page.waitForTimeout(250);
}
async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250); // dialog pop-in (180 ms) settles
  const m = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, ox: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  sizes[name] = `${m.w}x${m.h} dpr ${m.dpr} overflowX ${m.ox}`;
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}
async function crop(page: Page, target: Locator, name: string, pad = 12): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error(`${name}: not visible`);
  const vw = await page.evaluate(() => window.innerWidth);
  const x = Math.max(0, box.x - pad);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x, y: Math.max(0, box.y - pad), width: Math.min(vw - x, box.width + 2 * pad), height: box.height + 2 * pad } });
}
async function both(page: Page, name: string, before?: () => Promise<void>): Promise<void> {
  for (const [w, h] of [[1440, 900], [1100, 760]] as const) {
    await resize(w, h);
    if (before) await before();
    await shot(page, `${name}-${w}`);
  }
}

test('t087_start_empty_about', async () => {
  const { page } = launched;
  await resize(1440, 900);
  await shot(page, '00-start-1440');
  await createViaUi(page, { name: 'Ăn quả nhớ kẻ trồng cây', aspect: '16:9', fps: 30 });
  await expect(page.getByRole('toolbar')).toBeVisible();
  await both(page, '01-empty');
  await page.locator('section.about').getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Giới thiệu BETO' })).toBeVisible();
  await both(page, '07-about');
});

test('t087_clips_export_settings_toast_focus', { tag: '@media' }, async () => {
  test.setTimeout(240_000);
  const { page } = launched;
  const [video, audio] = await importFixtureAssets(launched, ['coded-1080p30-h264-10s.mp4', 'audio-only-30s.m4a'], 120_000);
  if (!video || !audio) throw new Error('fixtures not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const a1 = makeTrack('audio', { order: 1, name: 'A1' });
  const t1 = makeTrack('text', { order: 2, name: 'T1' });
  const s1 = makeTrack('subtitle', { order: 3, name: 'S1' });
  const c1 = makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 0, sourceOutUs: 6 * US });
  const c2 = makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 5 * US, sourceInUs: 2 * US, sourceOutUs: 9 * US });
  const c3 = makeClip({ trackId: v1.id, assetId: video.id, timelineStartUs: 13 * US, sourceOutUs: 8 * US });
  const music = makeClip({ trackId: a1.id, assetId: audio.id, timelineStartUs: 0, sourceOutUs: 20 * US, fadeInUs: 2 * US, fadeOutUs: 3 * US });
  const transitions = [
    makeTransition({ trackId: v1.id, kind: 'fadeFromBlack', toClipId: c1.id, durationUs: US }),
    makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: c1.id, toClipId: c2.id, durationUs: US }),
    makeTransition({ trackId: v1.id, kind: 'fadeToBlack', fromClipId: c3.id, durationUs: 2 * US }),
  ];
  const project = makeProject({
    name: 'Vlog Đà Nẵng tháng 10',
    assets: [video, audio],
    tracks: [v1, a1, t1, s1],
    clips: [c1, c2, c3, music],
    textOverlays: [makeTextOverlay({ trackId: t1.id, timelineStartUs: US, durationUs: 4 * US, text: 'Ăn quả nhớ kẻ trồng cây' })],
    subtitleCues: [makeCue({ trackId: s1.id, startUs: 6 * US, endUs: 10 * US, text: 'đường ưu ái ở Đà Nẵng' })],
    transitions,
  });
  await page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
  await expect(itemLocator(page, c2.id)).toBeVisible();
  await itemLocator(page, c2.id).click({ position: { x: 80, y: 40 } });
  await expect(itemLocator(page, c2.id)).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(5, 5);
  await both(page, '02-clips-selected');
  await resize(1440, 900);
  await crop(page, page.locator('.workspace > .timeline'), '02b-timeline-crop-1440', 0);
  // hover state of a not-selected clip (trim handles)
  await itemLocator(page, c3.id).hover({ position: { x: 60, y: 30 } });
  await crop(page, itemLocator(page, c3.id), '10-trim-hover-c3', 16);
  await crop(page, itemLocator(page, c2.id), '10-trim-selected-c2', 16);
  await page.mouse.move(5, 5);
  // focus rings: X marker (Tab from clip B) and a toolbar button (Tab from the previous one)
  await itemLocator(page, c1.id).focus(); // the X is the stop between the two clips of the crossfade (T-089)
  await page.keyboard.press('Tab');
  const marker = page.getByTestId('crossfade-marker');
  await expect(marker).toBeFocused();
  await crop(page, marker, '08-focus-xfade-marker', 24);
  await crop(page, itemLocator(page, c1.id).locator('xpath=..'), '08-focus-xfade-lane', 4);
  await itemLocator(page, c2.id).focus();
  await crop(page, itemLocator(page, c2.id), '08-focus-clip-selected', 16);
  await toolbarButton(page, 'Mở').focus();
  await page.keyboard.press('Tab');
  await crop(page, page.locator('.toolbar-group[data-group="project"]'), '08-focus-toolbar-project-group', 12);
  await crop(page, page.getByRole('toolbar'), '08-focus-toolbar-full', 0);
  sizes.focusedToolbar = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
  await page.mouse.click(5, 5);
  // export dialog
  await page.getByRole('button', { name: 'Xuất video' }).click();
  await expect(page.getByTestId('export-dialog')).toBeVisible();
  await both(page, '03-export');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('export-dialog')).toBeHidden();
  // settings VI, invalid draft, EN
  await toolbarButton(page, 'Cài đặt').click();
  const dialog = page.getByRole('dialog', { name: 'Cài đặt', exact: true });
  await expect(dialog).toBeVisible();
  await both(page, '04-settings-vi');
  const limit = dialog.getByLabel('Giới hạn bộ nhớ đệm (GB)');
  await limit.fill('abc');
  await limit.press('Tab');
  await expect(limit).toHaveAttribute('aria-invalid', 'true');
  await shot(page, '04-settings-vi-invalid-1100');
  await dialog.getByLabel('Ngôn ngữ').selectOption('en');
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
  await both(page, '04-settings-en');
  await page.getByRole('dialog', { name: 'Settings', exact: true }).getByLabel('Language').selectOption('vi');
  await page.keyboard.press('Escape');
  // error toasts (2 codes) over the editor
  await page.evaluate(() => window.__betoTest?.notifyError?.('DISK_FULL'));
  await page.evaluate(() => window.__betoTest?.notifyError?.('FFMPEG_EXIT_NONZERO'));
  await expect(page.getByTestId('error-toast').first()).toBeVisible();
  await both(page, '05-toast');
  await crop(page, page.locator('.toast-stack'), '05b-toast-crop-1100', 12);
  await page.getByTestId('error-toast').first().getByRole('button').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await crop(page, page.locator('.toast-stack'), '05c-toast-focus-1100', 12);
});

test('t087_statusbar_long_name_and_project_error', async () => {
  const { page } = launched;
  await openProject(page, makeScene().project);
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  const bad = join(work, 'not-a-project.beto.json');
  writeFileSync(bad, 'this is not json');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [bad] });
  await toolbarButton(page, 'Mở').click();
  await expect(page.getByTestId('error-toast')).toBeVisible(); // T-089: a project error is a toast
  await hook(page, 'renameProject', 'Phóng sự cuối cùng về đường ưu ái ở Đà Nẵng và chuyện ăn quả nhớ kẻ trồng cây của bà con miền Trung '.repeat(2).slice(0, 200));
  await both(page, '06-statusbar-long');
  await crop(page, page.locator('.statusbar'), '06b-statusbar-crop-1100', 4);
  await resize(1440, 900);
  await crop(page, page.locator('.statusbar'), '06b-statusbar-crop-1440', 4);
});

test('t087_measure_computed_styles', async () => {
  const { page } = launched;
  await openProject(page, makeScene().project);
  const out: Record<string, unknown> = {};
  for (const w of [1440, 1100]) {
    await resize(w, 760);
    out[`w${w}`] = await page.evaluate(() => {
      const q = (s: string) => document.querySelector<HTMLElement>(s);
      const cs = (s: string, p: string[]) => { const el = q(s); if (!el) return null; const c = getComputedStyle(el); return Object.fromEntries(p.map((k) => [k, c.getPropertyValue(k)])); };
      const h = (s: string) => q(s)?.getBoundingClientRect().height ?? null;
      return {
        root: cs('html', ['font-size']), body: cs('body', ['font-size', 'background-color']),
        toolbarBtn: cs('.toolbar button', ['font-size', 'height']), panelH2: cs('.panel h2', ['font-size']),
        mediaEmpty: cs('.panel.media-bin p, .media-bin-body p', ['font-size']),
        timelineCtrlBtn: cs('.timeline-controls button', ['font-size']), zoomBtn: cs('[data-testid="timeline-zoom-out"]', ['font-size', 'background-color', 'border-color']),
        controlsHeight: h('.timeline-controls'), toolbarHeight: h('.toolbar'), statusbarHeight: h('.statusbar'),
        tick: cs('.timeline-tick', ['font-size', 'color']), statusbar: cs('.statusbar', ['background-color', 'color']),
        aboutBtn: cs('.statusbar .panel.about button', ['font-size', 'height']),
        inspectorEmpty: cs('.panel.inspector p', ['font-size', 'color']),
        lane: cs('.timeline-scroll', ['background-color']), header: cs('.timeline-header', ['background-color']),
      };
    });
  }
  writeFileSync(join(SHOTS, 'computed-styles.json'), JSON.stringify(out, null, 2));
});
