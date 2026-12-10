// T-089 (UI review High 2 + Q6): the timeline control bar is ONE row at 1100 / 1280 / 1440 px in Vietnamese (before: "Phóng to" wrapped to a
// second row at 1100 and pushed track S1 out of view), and the zoom buttons are icon buttons that keep their testids and names.
// T-093: the same one-row check in English (language saved in settings, applied at the next start), since the vi test cannot see an en-only wrap.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import { relaunch } from '../project/project-helpers';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, makeScene, openProject } from './timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, makeScene().project);
});
test.afterEach(async () => {
  await dispose(launched);
});

async function resize(width: number, height: number): Promise<void> {
  const { app, page } = launched;
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]?.setContentSize(w ?? 0, h ?? 0), [width, height]);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
}

/** English the way a user gets it: saved in settings, applied at the next start (settings.spec: language_choice_is_applied_at_next_start). */
async function restartInEnglish(): Promise<void> {
  await launched.page.evaluate(() => window.api.invoke('settings:set', { locale: 'en' }));
  await launched.app.close();
  launched = await relaunch(launched);
  await openProject(launched.page, makeScene().project);
  await expect(launched.page.locator('html')).toHaveAttribute('lang', 'en');
}

// T-093: the same bar in English (longer labels than vi in places: "Ripple delete", "Zoom in", "+ Track video"); measurements go to stdout.
for (const locale of ['vi', 'en'] as const) {
  for (const width of [1100, 1280, 1440] as const) {
    test(`test_timelineControls_at_${width}px_in_${locale}_are_one_row_with_nothing_cut`, async () => {
      // Arrange
      if (locale === 'en') await restartInEnglish();
      const { page } = launched;
      await resize(width, 760);
      // Act: the rows of the bar = distinct vertical centres of its buttons and readout
      const m = await page.locator('.timeline-controls').evaluate((bar) => {
        const centres = [...bar.querySelectorAll('button, .timeline-zoom-level')].map((e) => {
          const r = e.getBoundingClientRect();
          return Math.round((r.top + r.bottom) / 2);
        });
        const last = bar.querySelector('[data-testid="timeline-zoom-in"]')?.getBoundingClientRect();
        const first = bar.querySelector('[data-testid="timeline-zoom-out"]')?.getBoundingClientRect();
        return { rows: new Set(centres).size, height: bar.getBoundingClientRect().height, scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth, lastRight: last?.right ?? 0, barRight: bar.getBoundingClientRect().right, zoomOutLeft: first?.left ?? 0, readout: bar.querySelector('.timeline-zoom-level')?.textContent ?? '' };
      });
      process.stdout.write(`LAYOUT timeline-controls-${locale}-${width}x760 ${JSON.stringify(m)}\n`);
      // Assert
      expect(m.rows).toBe(1);
      expect(m.height).toBeLessThanOrEqual(36);
      expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
      expect(m.lastRight).toBeLessThanOrEqual(m.barRight);
      await expect(page.getByTestId('timeline-zoom-out')).toBeVisible();
      await expect(page.getByTestId('timeline-zoom-in')).toBeVisible();
      await expect(page.getByTestId('timeline-zoom-in')).toHaveAccessibleName(locale === 'en' ? 'Zoom in' : 'Phóng to');
    });
  }
}

test('test_timelineControls_zoom_buttons_are_icon_buttons_that_keep_testid_and_name', async () => {
  // Arrange
  const { page } = launched;
  const zoomIn = page.getByTestId('timeline-zoom-in');
  const zoomOut = page.getByTestId('timeline-zoom-out');
  // Act + Assert: icon, no visible text, 28 px square, name + tooltip from the label
  await expect(zoomIn.locator('svg[data-icon="zin"]')).toHaveCount(1);
  await expect(zoomOut.locator('svg[data-icon="zout"]')).toHaveCount(1);
  await expect(zoomIn).toHaveAccessibleName('Phóng to');
  await expect(zoomOut).toHaveAccessibleName('Thu nhỏ');
  await expect(zoomIn).toHaveAttribute('title', 'Phóng to');
  await expect(zoomIn).toHaveText('');
  const box = await zoomIn.boundingBox();
  expect([box?.width, box?.height]).toEqual([28, 28]);
  // the zoom still works
  await zoomIn.click();
  await expect(page.getByTestId('timeline-zoom-level')).toHaveText('75 px/giây');
});

test('test_timelineControls_below_1280px_add_track_buttons_show_only_their_own_icon_but_keep_their_names', async () => {
  // Arrange: one icon per track kind (PM ruling on T-089 round 1), so the four buttons are told apart without the label
  const { page } = launched;
  await resize(1100, 760);
  const group = page.getByRole('group', { name: 'Thao tác dòng thời gian' });
  const kinds = [
    { name: '+ Track video', icon: 'film' },
    { name: '+ Track âm thanh', icon: 'music' },
    { name: '+ Track chữ', icon: 'text' },
    { name: '+ Track phụ đề', icon: 'cc' },
  ];
  // Act + Assert
  for (const { name, icon } of kinds) {
    const add = group.getByRole('button', { name, exact: true });
    await expect(add).toBeVisible();
    await expect(add.locator(`svg[data-icon="${icon}"]`)).toHaveCount(1);
    await expect(add.locator('.btn-label')).toBeHidden();
    await expect(add).toHaveAttribute('title', name);
  }
  const labelled = group.getByRole('button', { name: '+ Track video', exact: true });
  await resize(1440, 760);
  await expect(labelled.locator('.btn-label')).toBeVisible();
  await expect(labelled.locator('.btn-label')).toHaveText('Track video'); // the "+" is dropped from the visible text, the name keeps it
});
