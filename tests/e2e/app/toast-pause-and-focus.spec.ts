// T-089 (UI review Medium 7, PM Q3): a toast waits while the pointer is over it or focus is inside it, and when the focused toast goes away
// focus returns to where it was (or to the toolbar), never to <body>. The 8 s timer is real (TOAST_MS), so the two waits below are 8.5 s.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, makeScene, openProject } from '../timeline/timeline-helpers';

test.setTimeout(90_000); // the toast timer is real: the hover test alone takes about 17 s
let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, makeScene().project);
  await launched.page.waitForFunction(() => typeof window.__betoTest?.notifyError === 'function');
});
test.afterEach(async () => {
  await dispose(launched);
});

const raise = (page: Page, code: string): Promise<void> => page.evaluate((c) => void window.__betoTest?.notifyError?.(c), code);
const activeLabel = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? '');

test('test_toast_pointer_over_it_keeps_it_longer_than_8_seconds_and_it_goes_after_the_pointer_leaves', async () => {
  // Arrange
  const { page } = launched;
  await raise(page, 'DISK_FULL');
  const toast = page.getByTestId('error-toast');
  await expect(toast).toHaveCount(1);
  // Act: the pointer rests on the toast for longer than TOAST_MS
  await toast.hover();
  await page.waitForTimeout(8500);
  // Assert: still there after 8.5 s of hovering
  await expect(toast).toHaveCount(1);
  // Act: the pointer leaves; the toast had ~7.9 s left (it was hovered right after it appeared)
  await page.mouse.move(2, 2);
  await page.waitForTimeout(6000);
  // Assert: it was NOT dismissed by the pause (still there 6 s later) and it does resume: gone within 3 s more (8 s at most after leaving)
  await expect(toast).toHaveCount(1);
  await expect(toast).toHaveCount(0, { timeout: 3000 });
});

test('test_toast_focus_inside_it_keeps_it_and_closing_returns_focus_to_the_previous_element', async () => {
  // Arrange: focus is on the "Xuất video" button, then a toast appears and its close button takes the focus
  const { page } = launched;
  const opener = page.getByRole('button', { name: 'Xuất video' });
  await opener.focus();
  await raise(page, 'JOB_RUNNING');
  const toast = page.getByTestId('error-toast');
  const close = toast.getByRole('button', { name: 'Đóng thông báo' });
  await close.focus();
  // Act: focus stays in the toast for longer than TOAST_MS, then it is closed from the keyboard
  await page.waitForTimeout(8500);
  await expect(toast).toHaveCount(1);
  await page.keyboard.press('Enter');
  // Assert: the toast is gone and focus is back on the opener, not on <body>
  await expect(toast).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('test_toast_closed_with_focus_and_no_previous_element_moves_focus_into_the_toolbar', async () => {
  // Arrange: nothing has focus (the page was clicked on empty space), a toast appears and gets the focus
  const { page } = launched;
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await raise(page, 'DISK_FULL');
  const toast = page.getByTestId('error-toast');
  await toast.getByRole('button', { name: 'Đóng thông báo' }).focus();
  // Act
  await page.keyboard.press('Enter');
  // Assert
  await expect(toast).toHaveCount(0);
  expect(await activeLabel(page)).not.toBe('BODY');
  expect(await page.evaluate(() => document.activeElement?.closest('[role="toolbar"]') !== null)).toBe(true);
});

test('test_toast_second_toast_focused_from_nowhere_does_not_send_focus_back_to_the_element_of_the_first_one', async () => {
  // Arrange: a clip (not a toolbar button) has the focus, a first toast takes it and is closed: focus goes back to the clip
  const { page } = launched;
  const clip = page.getByTestId('timeline-item').first();
  await clip.focus();
  await raise(page, 'DISK_FULL');
  const toast = page.getByTestId('error-toast');
  await toast.getByRole('button', { name: 'Đóng thông báo' }).focus();
  await page.keyboard.press('Enter');
  await expect(toast).toHaveCount(0);
  await expect(clip).toBeFocused();
  // Act: nothing has the focus any more, a second toast takes it from nowhere and is closed
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await raise(page, 'JOB_RUNNING');
  await toast.getByRole('button', { name: 'Đóng thông báo' }).focus();
  await page.keyboard.press('Enter');
  // Assert: focus goes to the toolbar, not back to the clip of the first toast
  await expect(toast).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.closest('[role="toolbar"]') !== null)).toBe(true);
});
