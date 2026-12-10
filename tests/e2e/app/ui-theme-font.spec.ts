// P14a (UI-01, UI-03, D2, D3): the page carries the static dark theme, and the UI keeps the system font stack even after the text
// rasteriser has loaded Be Vietnam Pro into document.fonts (that family is for text drawn onto the video only).
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose } from '../timeline/timeline-helpers';
import { cue, openTextProject, textProject } from '../subtitles/subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_theme_html_has_data_theme_dark_and_body_uses_bg_token', async () => {
  // Arrange: the app just started
  const { page } = launched;
  // Act
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  // Assert: static dark theme (no switch, D2) and the --bg token (#121110) painted on the body
  expect(theme).toBe('dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 17, 16)');
});

test('test_uiFont_after_text_raster_loaded_stays_system_stack', async () => {
  // Arrange: the first toolbar button's font before any text is drawn
  const { page } = launched;
  const button = page.getByRole('toolbar').locator('button').first();
  const before = await button.evaluate((el) => getComputedStyle(el).fontFamily);
  // Act: a project with a subtitle makes the preview engine load the bundled fonts
  await openTextProject(page, textProject({ cues: (id) => [cue(id, 'Xin chào', 0, 2)] }).project);
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Be Vietnam Pro') && f.status === 'loaded')), { timeout: 20_000 })
    .toBe(true);
  const after = await button.evaluate((el) => getComputedStyle(el).fontFamily);
  // Assert: unchanged, a system stack, never the video font
  expect(after).toBe(before);
  expect(after).toContain('-apple-system');
  expect(after).not.toContain('Be Vietnam Pro');
});
