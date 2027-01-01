// T-089 (UI review Medium 7, PM Q3): a toast waits while the pointer is over it or focus is inside it, and when the focused toast goes away
// focus returns to where it was (or to the toolbar), never to <body>. The 8 s timer is real (TOAST_MS), so the waits below are 8.5 s.
// T-133: the whole window losing focus (user switches apps) is not focus leaving the toast: the hold stays.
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

/** Another window takes the focus (what switching apps does to this one) or the app's window gets it back. A second real window keeps the page's activeElement where it was, which BrowserWindow.blur() does not on macOS. */
const setWindowFocus = (app: LaunchedApp['app'], focused: boolean): Promise<void> =>
  app.evaluate(async ({ BrowserWindow }, on) => {
    const blank = (w: { webContents: { getURL(): string } }): boolean => w.webContents.getURL() === 'about:blank';
    const windows = BrowserWindow.getAllWindows(); // not in creation order once another window has had the focus
    const main = windows.find((w) => !blank(w));
    const other = windows.find(blank);
    if (on) return main?.focus();
    const win = other ?? new BrowserWindow({ width: 200, height: 200 });
    if (!other) await win.loadURL('about:blank');
    win.focus();
  }, focused);
const hasFocus = (page: Page): Promise<boolean> => page.evaluate(() => document.hasFocus());
/** The OS may take a moment (or ignore the first request) to move the focus, so the request is repeated until the page reports it. */
const switchWindowFocus = ({ app, page }: LaunchedApp, focused: boolean): Promise<void> =>
  expect.poll(async () => (await setWindowFocus(app, focused), await page.waitForTimeout(200), hasFocus(page)), { timeout: 10_000 }).toBe(focused);

/** Playwright pretends every page has focus (document.hasFocus() is always true); a window blur is only real once that emulation is off and the window really owns the focus. */
async function useRealWindowFocus(l: LaunchedApp): Promise<void> {
  const cdp = await l.page.context().newCDPSession(l.page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await switchWindowFocus(l, true);
}

test('test_toast_window_loses_focus_while_focus_is_inside_it_keeps_it_longer_than_8_seconds', async () => {
  // Arrange: a toast whose close button has the keyboard focus
  const { page } = launched;
  await useRealWindowFocus(launched);
  await raise(page, 'JOB_RUNNING');
  const toast = page.getByTestId('error-toast');
  const close = toast.getByRole('button', { name: 'Đóng thông báo' });
  await close.focus();
  await expect(close).toBeFocused();
  // Act: the user switches to another app (the window blurs, the element keeps its place), then waits longer than TOAST_MS
  await switchWindowFocus(launched, false);
  await page.waitForTimeout(8500);
  // Assert: the toast is still there and the close button is still the active element
  await expect(toast).toHaveCount(1);
  expect(await activeLabel(page)).toBe('Đóng thông báo');
});

test('test_toast_window_focus_comes_back_after_a_window_blur_then_the_hold_is_still_released_by_moving_focus_away', async () => {
  // Arrange: the toast has the focus and the window blurred and came back
  const { page } = launched;
  await useRealWindowFocus(launched);
  await raise(page, 'JOB_RUNNING');
  const toast = page.getByTestId('error-toast');
  await toast.getByRole('button', { name: 'Đóng thông báo' }).focus();
  await switchWindowFocus(launched, false);
  await switchWindowFocus(launched, true);
  // Act: focus moves to a real element of the page (a real blur inside the page), then the toast's 8 s run out
  await page.getByRole('button', { name: 'Xuất video' }).focus();
  await page.waitForTimeout(8500);
  // Assert: nothing holds the toast any more, so it timed out
  await expect(toast).toHaveCount(0);
});

test('test_toast_window_blur_and_return_then_closing_it_gives_focus_back_to_the_element_that_had_it_before', async () => {
  // Arrange: a clip has the focus, a toast appears and its close button takes the focus
  const { page } = launched;
  await useRealWindowFocus(launched);
  const clip = page.getByTestId('timeline-item').first();
  await clip.focus();
  await raise(page, 'JOB_RUNNING');
  const toast = page.getByTestId('error-toast');
  await toast.getByRole('button', { name: 'Đóng thông báo' }).focus();
  // Act: the user leaves the app and comes back (the focus event of the return has no relatedTarget), then closes the toast from the keyboard
  await switchWindowFocus(launched, false);
  await switchWindowFocus(launched, true);
  await page.keyboard.press('Enter');
  // Assert: the toast is gone and focus is back on the clip, not on the toolbar fallback
  await expect(toast).toHaveCount(0);
  await expect(clip).toBeFocused();
});
