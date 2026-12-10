// T-089 (fixes of the T-087 review of P14): root font size, ruler text size, the trim handle look, the Export dialog buttons.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, itemLocator, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
let scene: ReturnType<typeof makeScene>;
test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
  await openProject(launched.page, scene.project);
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_appCss_root_font_size_is_13px_and_panel_titles_stay_above_body_text', async () => {
  // Arrange + Act
  const m = await launched.page.evaluate(() => {
    const size = (el: Element | null): number => (el ? parseFloat(getComputedStyle(el).fontSize) : Number.NaN);
    return {
      html: size(document.documentElement),
      body: size(document.body),
      toolbarButton: size(document.querySelector('.toolbar button')),
      panelTitle: size(document.querySelector('.panel h2')),
      mediaName: size(document.querySelector('.panel .muted')),
    };
  });
  // Assert: 13 px body (design-guidelines Typography), so the 15 px panel title is the bigger text
  expect(m.html).toBe(13);
  expect(m.body).toBe(13);
  expect(m.toolbarButton).toBe(13);
  expect(m.panelTitle).toBeGreaterThan(m.mediaName);
});

test('test_timeline_ruler_tick_text_is_at_least_11px', async () => {
  // Arrange + Act
  const size = await launched.page.locator('.timeline-tick').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  // Assert
  expect(size).toBeGreaterThanOrEqual(11);
});

test('test_timeline_trim_handle_is_hidden_at_rest_and_a_3px_amber_bar_when_the_clip_is_selected', async () => {
  // Arrange: clip B is not selected, the pointer is away
  const { page } = launched;
  const handle = itemLocator(page, scene.clipB.id).getByTestId('trim-end');
  await page.mouse.move(2, 2);
  // Assert: invisible at rest
  await expect(handle).toHaveCSS('opacity', '0');
  // Act: select it
  await itemLocator(page, scene.clipB.id).click({ position: { x: 60, y: 30 } });
  await page.mouse.move(2, 2);
  // Assert: fully visible, drawn as a 3 px bar in the --select colour (5.4:1 on the video clip body), and the 8 px hit area is unchanged
  await expect(handle).toHaveCSS('opacity', '1');
  const bar = await handle.evaluate((el) => {
    const s = getComputedStyle(el, '::after');
    return { width: s.width, background: s.backgroundColor, content: s.content };
  });
  expect(bar.width).toBe('3px');
  expect(bar.background).toBe('rgb(242, 181, 68)');
  expect((await handle.boundingBox())?.width).toBe(8);
});

test('test_exportDialog_buttons_read_close_then_export_and_export_is_the_primary_button', async () => {
  // Arrange
  const { page } = launched;
  await page.getByRole('button', { name: 'Xuất video' }).click();
  const dialog = page.getByTestId('export-dialog');
  await expect(dialog).toBeVisible();
  // Act
  const order = await dialog.locator('.export-actions').last().evaluate((row) => [...row.querySelectorAll('button')].map((b) => b.getAttribute('data-testid')));
  // Assert: Đóng, then Xuất at the right end; Xuất is the one amber button of the dialog
  expect(order).toEqual(['export-close', 'export-start']);
  await expect(dialog.locator('.btn-pri')).toHaveCount(1);
  await expect(dialog.getByTestId('export-start')).toHaveClass(/btn-pri/);
  await expect(dialog.getByTestId('export-close')).not.toHaveClass(/btn-pri/);
});
