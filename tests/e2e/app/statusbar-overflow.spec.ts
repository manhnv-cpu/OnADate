// P14d fix round 1 (review M1): the status bar is 28 px high and shows the project name and the last error as plain text. A 200-char name
// (the cap of project-actions.ts) or a long error must be cut with an ellipsis inside the bar: no second line, no page scrollbar, and the
// buttons at both ends (Export in the toolbar, About at the right end of the bar) stay on screen.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { toolbarButton } from '../project/project-helpers';
import { dispose, hook, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, makeScene().project);
});
test.afterEach(async () => {
  await dispose(launched);
});

const UNBROKEN_NAME = 'N'.repeat(200);
const SPACED_NAME = 'Phong su cuoi cung '.repeat(11).slice(0, 200);
const LONG_ERROR = 'Khong mo duoc tep du an vi tep bi hong hoac khong dung dinh dang, hay thu mo lai tep khac hoac khoi phuc tu ban tu dong luu gan nhat. '.repeat(3);

/** Content width 1100 is the smallest window (UI-06); the OS may cap the height, which this rule does not depend on. */
async function resize(width: number, height: number): Promise<void> {
  const { app, page } = launched;
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]?.setContentSize(w ?? 0, h ?? 0), [width, height]);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
}

/** The project name goes through the same store command as a rename (the dialog cap is not enforced there, which is the worst case). */
async function showLongStatus(page: Page, name: string, withError: boolean): Promise<void> {
  await hook(page, 'renameProject', name);
  await expect(page.getByTestId('project-status')).toContainText(name);
  // No e2e path yields an error of a chosen length, so the same markup project/index.tsx renders for `autosaveFailed` (a `.project-error` span, the only text of that kind left in the bar) is appended to the project section
  if (withError) {
    await page.evaluate((text) => {
      const span = document.createElement('span');
      span.className = 'project-error';
      span.setAttribute('role', 'alert');
      span.textContent = text;
      document.querySelector('.statusbar .panel.project')?.append(span);
    }, LONG_ERROR);
  }
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    const rect = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
    const status = document.querySelector<HTMLElement>('[data-testid="project-status"] .project-name'); // the name is the part that is cut (T-089); the "unsaved" mark never is
    const about = rect('.statusbar .panel.about button');
    const project = rect('.statusbar .panel.project');
    const exportBtn = rect('.toolbar-group[data-group="export"] button');
    return {
      barHeight: rect('.statusbar')?.height ?? 0,
      barBottom: rect('.statusbar')?.bottom ?? 0,
      pageOverflowX: root.scrollWidth - root.clientWidth,
      pageOverflowY: root.scrollHeight - root.clientHeight,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      aboutRight: about?.right ?? Infinity,
      aboutLeft: about?.left ?? -1,
      projectRight: project?.right ?? Infinity,
      exportRight: exportBtn?.right ?? Infinity,
      statusOverflow: status ? getComputedStyle(status).textOverflow : '',
      statusCut: status ? status.scrollWidth > status.clientWidth : false,
    };
  });
}

test('test_statusbar_200_char_unbroken_name_and_long_error_stay_in_28px_bar_without_page_scroll', async () => {
  // Arrange: narrowest window, a name that cannot wrap, plus a long error
  const { page } = launched;
  await resize(1100, 700);
  await showLongStatus(page, UNBROKEN_NAME, true);
  // Act
  const m = await measure(page);
  // Assert: bar height and page scroll
  expect(m.barHeight).toBe(28);
  expect(m.pageOverflowX).toBeLessThanOrEqual(0);
  expect(m.pageOverflowY).toBeLessThanOrEqual(0);
  // Assert: the text is cut with an ellipsis, not clipped silently or spilled
  expect(m.statusOverflow).toBe('ellipsis');
  expect(m.statusCut).toBe(true);
  // Assert: About stays inside the window and to the right of the project text, Export is still on screen
  await expect(page.locator('.statusbar .panel.about button')).toBeVisible();
  expect(m.aboutRight).toBeLessThanOrEqual(m.innerWidth);
  expect(m.projectRight).toBeLessThanOrEqual(m.aboutLeft);
  await expect(page.locator('.toolbar-group[data-group="export"] button').first()).toBeVisible();
  expect(m.exportRight).toBeLessThanOrEqual(m.innerWidth);
});

test('test_statusbar_200_char_name_with_spaces_does_not_wrap_to_a_second_line', async () => {
  // Arrange: a name that CAN wrap (spaces) and a long error
  const { page } = launched;
  await resize(1100, 700);
  await showLongStatus(page, SPACED_NAME, true);
  // Act
  const m = await measure(page);
  const lines = await page.getByTestId('project-status').evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  // Assert: one line, the bar keeps 28 px and sits inside the window (nothing spills below it)
  expect(lines).toBe(1);
  expect(m.barHeight).toBe(28);
  expect(m.barBottom).toBeLessThanOrEqual(m.innerHeight);
  expect(m.pageOverflowX).toBeLessThanOrEqual(0);
  expect(m.pageOverflowY).toBeLessThanOrEqual(0);
});

test('test_statusbar_cut_project_name_has_title_with_the_full_text', async () => {
  // Arrange: a name cut by the ellipsis (the project is dirty after the rename, so the status text also carries the "unsaved" suffix)
  const { page } = launched;
  await resize(1100, 700);
  await showLongStatus(page, UNBROKEN_NAME, false);
  // Act
  const status = page.getByTestId('project-status');
  const fullText = ((await status.textContent()) ?? '').trim();
  // Assert: hovering the cut text reveals the whole name (and the suffix) through the title
  expect(fullText).toContain(UNBROKEN_NAME);
  await expect(status).toHaveAttribute('title', fullText);
});

test('test_statusbar_real_project_error_goes_to_a_toast_not_the_status_bar', async () => {
  // Arrange: the real error path: open a file that is not a project through the toolbar "Mở" button, the open panel stubbed
  const { page } = launched;
  const work = join(realpathSync(launched.userDataDir), 'work');
  mkdirSync(work);
  const bad = join(work, 'not-a-project.beto.json');
  writeFileSync(bad, 'this is not json');
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: [bad] });
  // Act
  await toolbarButton(page, 'Mở').click();
  // Assert (T-089, Q1): a one-shot error is a toast with the full sentence and a close button; the bar keeps only lasting state
  const toast = page.getByTestId('error-toast');
  await expect(toast).toHaveAttribute('data-code', 'PROJECT_PARSE_ERROR');
  await expect(toast).toContainText('File dự án bị hỏng hoặc không đọc được.');
  await expect(toast.getByRole('button', { name: 'Đóng thông báo' })).toBeVisible();
  await expect(page.locator('.statusbar .project-error')).toHaveCount(0);
});

test('test_statusbar_unsaved_mark_stays_visible_when_a_200_char_name_is_cut', async () => {
  // Arrange: 1100 px window, a dirty project (the rename is an edit) with an unbroken 200-char name
  const { page } = launched;
  await resize(1100, 700);
  await showLongStatus(page, UNBROKEN_NAME, false);
  // Act
  const unsaved = page.locator('.statusbar .project-unsaved');
  const [mark, bar] = await Promise.all([unsaved.boundingBox(), page.locator('.statusbar').boundingBox()]);
  // Assert: the mark is shown whole inside the bar, while the name is the part that is cut
  await expect(unsaved).toHaveText('chưa lưu');
  expect(mark?.width ?? 0).toBeGreaterThan(40);
  expect((mark?.x ?? 0) + (mark?.width ?? 0)).toBeLessThanOrEqual((bar?.x ?? 0) + (bar?.width ?? 0));
  expect((await measure(page)).statusCut).toBe(true);
  expect(await unsaved.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('test_statusbar_about_button_sits_at_the_right_edge_with_a_short_name', async () => {
  // Arrange: wide window, the short scene name
  const { page } = launched;
  await resize(1440, 700);
  // Act
  const m = await measure(page);
  // Assert: the button is at the right end (12 px bar padding), not next to the name
  expect(m.innerWidth - m.aboutRight).toBeLessThanOrEqual(14);
});
