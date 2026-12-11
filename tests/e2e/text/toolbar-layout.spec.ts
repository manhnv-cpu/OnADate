// UI-04 (P14c): the editor toolbar is ONE row, at most 48 px high, at 1100 / 1280 / 1440 px, in vi and en, no button label breaks onto a
// second line, and nothing sticks out to the right (a hidden button would be unreachable). Exactly one primary button ("Xuất video");
// Cắt / Xoá / "+ Track ..." live on the timeline's control bar, not the toolbar.
// T-095: the en case runs the app really in English (language saved in settings, applied at the next start, as in
// timeline-controls-layout.spec.ts) and measures the real toolbar; each test starts a fresh app with its own empty userData, so no locale leaks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { REPO_ROOT, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { relaunch } from '../project/project-helpers';
import { dispose } from '../timeline/timeline-helpers';
import { openTextProject, textProject } from '../subtitles/subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

/** One string of a real locale catalog (src/renderer/<dir>/locales/<locale>.json), the file the app itself bundles. */
function catalog(dir: string, locale: 'vi' | 'en', key: string): string {
  const entries = JSON.parse(readFileSync(join(REPO_ROOT, 'src/renderer', dir, 'locales', `${locale}.json`), 'utf8')) as Record<string, string>;
  const value = entries[key];
  if (value === undefined) throw new Error(`catalog ${dir}/${locale}.json has no key ${key}`);
  return value;
}

/** Per toolbar `.btn-label`: its text and number of text lines (0 = hidden); the toolbar's rows and height; the page against the window. */
function measure(page: Page) {
  return page.getByRole('toolbar').evaluate((bar) => {
    const buttons = [...bar.querySelectorAll('.btn-label')].map((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      return { label: label.textContent ?? '', lines };
    });
    // items of one flex row share a vertical centre (align-items: center), whatever their own height; a gap over 2 px starts a new row
    // (sub-pixel layout makes equal centres differ by ~0.001, so rounding alone could split one row in two)
    const centres = [...bar.children].map((c) => { const r = c.getBoundingClientRect(); return (r.top + r.bottom) / 2; }).sort((x, y) => x - y);
    const rows = centres.reduce((n, c, i) => (i > 0 && c - (centres[i - 1] ?? c) > 2 ? n + 1 : n), 1);
    const doc = document.documentElement;
    return {
      buttons,
      rows,
      toolbarHeight: Math.round(bar.getBoundingClientRect().height),
      scrollWidth: bar.scrollWidth,
      clientWidth: bar.clientWidth,
      pageWidth: doc.scrollWidth,
      pageHeight: doc.scrollHeight,
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
    };
  });
}

/** Width exact (all assertions are width rules); height as the screen allows (a runner caps it near 672), never below the window's own minimum. */
async function resize(width: number, height: number): Promise<void> {
  const { app, page } = launched;
  // on screen first: a show() after setContentSize lets the OS constrain the window again (the 1440 vi case once measured 1100 wide)
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible() ?? false)).toBe(true);
  const floor = await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win?.setContentSize(w ?? 0, h ?? 0);
    return (win?.getMinimumSize()[1] ?? 0) - (win?.getSize()[1] ?? 0) + (win?.getContentSize()[1] ?? 0); // minimum content height
  }, [width, height]);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
  const reached = await page.evaluate(() => window.innerHeight);
  expect(reached).toBeLessThanOrEqual(height);
  expect(reached).toBeGreaterThanOrEqual(Math.min(height, floor));
}
async function openAtWidth(width: number, height = 800): Promise<void> {
  await openTextProject(launched.page, textProject().project);
  await resize(width, height);
}
/** English the way a user gets it: saved in settings, applied at the next start (settings.spec: language_choice_is_applied_at_next_start). */
async function restartInEnglish(): Promise<void> {
  await launched.page.evaluate(() => window.api.invoke('settings:set', { locale: 'en' }));
  await launched.app.close();
  launched = await relaunch(launched);
  await openTextProject(launched.page, textProject().project);
  await expect(launched.page.locator('html')).toHaveAttribute('lang', 'en');
}
/** One line per measurement on stdout, read back into the developer report. */
function record(name: string, size: Awaited<ReturnType<typeof measure>>): void {
  const { buttons: _buttons, ...rest } = size;
  test.info().annotations.push({ type: name, description: JSON.stringify(size) });
  process.stdout.write(`LAYOUT ${name} ${JSON.stringify(rest)}\n`);
}

test('test_toolbar_at_window_width_1280_has_no_overflow', async () => {
  // Arrange: a project open (every button shown) in a window whose content is 1280 px wide
  await openAtWidth(1280);
  // Act
  const size = await measure(launched.page);
  record('toolbar-vi-1280', size);
  expect(size.windowWidth).toBe(1280);
  // Assert: nothing sticks out to the right (a hidden button would be unreachable), the page is no wider than the window, one-line labels
  expect(size.clientWidth).toBeGreaterThan(0);
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
  expect(size.pageWidth).toBeLessThanOrEqual(size.windowWidth);
  expect(size.buttons.filter((b) => b.lines > 1)).toEqual([]);
});

for (const width of [1100, 1280, 1440] as const) {
  for (const locale of ['vi', 'en'] as const) {
    test(`test_toolbar_at_window_${width}_in_${locale}_is_one_row_le_48px`, async () => {
      // Arrange: a project open (every button enabled), the window at `width` (1100 is the minimum, create-main-window.ts), the app in `locale`
      if (locale === 'en') await restartInEnglish();
      else await openTextProject(launched.page, textProject().project);
      const { page } = launched;
      await resize(width, 700);
      const bar = page.getByRole('toolbar');
      if (locale === 'en') {
        // the app really is English: label and accessible name of the primary button and of "Add text" come from the real en catalog
        const exportLabel = catalog('features/export', 'en', 'export.open');
        const addTextLabel = catalog('features/text', 'en', 'text.add');
        await expect(bar.locator('.btn-pri')).toHaveAccessibleName(exportLabel);
        await expect(bar.locator('.btn-pri .btn-label')).toHaveText(exportLabel);
        await expect(bar.getByRole('button', { name: addTextLabel, exact: true })).toHaveCount(1);
        await expect(bar.getByRole('button', { name: addTextLabel, exact: true }).locator('.btn-label')).toHaveText(addTextLabel);
        await expect(bar.getByRole('button', { name: catalog('features/export', 'vi', 'export.open'), exact: true })).toHaveCount(0);
      }
      // Act
      const size = await measure(page);
      record(`toolbar-${locale}-${width}x700`, size);
      // Assert: measured at the requested width, one row, at most 48 px, no sideways scroll, every visible label on one line
      expect(size.windowWidth).toBe(width);
      expect(size.rows).toBe(1);
      expect(size.toolbarHeight).toBeLessThanOrEqual(48);
      expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
      expect(size.pageWidth).toBeLessThanOrEqual(size.windowWidth);
      expect(size.pageHeight).toBeLessThanOrEqual(size.windowHeight);
      expect(size.buttons.filter((b) => b.lines > 1)).toEqual([]);
    });
  }
}

test('test_toolbar_has_exactly_one_primary_button_export', async () => {
  // Arrange
  const { page } = launched;
  await openAtWidth(1280);
  // Act
  const primary = page.getByRole('toolbar').locator('.btn-pri');
  // Assert: one accent button, named "Xuất video", in the export group at the right end
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAccessibleName('Xuất video');
  const [button, bar] = await Promise.all([primary.boundingBox(), page.getByRole('toolbar').boundingBox()]);
  expect((button?.x ?? 0) + (button?.width ?? 0)).toBeGreaterThan((bar?.x ?? 0) + (bar?.width ?? 0) - 40);
});

test('test_toolbar_narrow_window_hides_project_and_srt_labels_but_keeps_names_and_shortcut_titles', async () => {
  // Arrange: below 1280 px the project and SRT groups are icon only
  const { page } = launched;
  await openAtWidth(1100, 700);
  const bar = page.getByRole('toolbar');
  // Act / Assert: the visible label is gone, the accessible name and the shortcut tooltip stay; Hoàn tác is icon only at any width
  await expect(bar.locator('[data-group="project"] .btn-label').first()).toBeHidden();
  await expect(bar.locator('[data-group="srt"] .btn-label').first()).toBeHidden();
  await expect(bar.getByRole('button', { name: 'Lưu', exact: true })).toHaveAttribute('title', /⌘S/);
  await expect(bar.getByRole('button', { name: 'Lưu thành…', exact: true })).toHaveAttribute('title', /⇧⌘S/);
  await expect(bar.getByRole('button', { name: 'Hoàn tác', exact: true })).toHaveAttribute('title', /⌘Z/);
  await expect(bar.getByRole('button', { name: 'Hoàn tác', exact: true }).locator('.btn-label')).toHaveCount(0);
  await expect(bar.locator('[data-group="insert"] .btn-label').first()).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Nhập SRT', exact: true })).toBeVisible();
});

test('test_timeline_bar_holds_split_delete_and_add_track_buttons', async () => {
  // Arrange
  const { page } = launched;
  await openAtWidth(1280);
  const names = ['Cắt', 'Xoá', '+ Track video', '+ Track âm thanh', '+ Track chữ', '+ Track phụ đề'];
  // Act
  const group = page.getByRole('group', { name: 'Thao tác dòng thời gian' });
  // Assert: the six buttons are in the timeline bar and none of them in the toolbar
  await expect(group.getByRole('button')).toHaveCount(6);
  for (const name of names) {
    await expect(group.getByRole('button', { name, exact: true })).toHaveCount(1);
    await expect(page.getByRole('toolbar').getByRole('button', { name, exact: true })).toHaveCount(0);
  }
});

test('test_timeline_bar_snap_and_ripple_are_toggle_buttons_and_zoom_shows_px_per_second', async () => {
  // Arrange: snap on, ripple off, zoom at its default
  const { page } = launched;
  await openAtWidth(1280);
  const snap = page.getByTestId('timeline-snap');
  const ripple = page.getByTestId('timeline-ripple');
  const zoom = page.getByTestId('timeline-zoom-level');
  // Assert: toggle buttons with aria-pressed, an icon each
  await expect(snap).toHaveAttribute('aria-pressed', 'true');
  await expect(ripple).toHaveAttribute('aria-pressed', 'false');
  await expect(snap.locator('svg[data-icon="magnet"]')).toHaveCount(1);
  await expect(ripple.locator('svg[data-icon="ripple"]')).toHaveCount(1);
  await expect(zoom).toHaveText('50 px/giây');
  // Act
  await ripple.click();
  await page.getByTestId('timeline-zoom-in').click();
  // Assert: pressed state flips, the zoom readout follows (50 x 1.5)
  await expect(ripple).toHaveAttribute('aria-pressed', 'true');
  await expect(zoom).toHaveText('75 px/giây');
});
