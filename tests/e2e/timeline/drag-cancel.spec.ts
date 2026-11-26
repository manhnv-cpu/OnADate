// Esc during a drag puts the item back and commits nothing (unit rules: tests/unit/renderer/timeline/drag-session.test.ts).
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { PX_PER_SECOND, clipsOn, currentProject, dispose, hook, itemLocator, makeScene, openProject, stableBox } from './timeline-helpers';
import type { Scene } from './timeline-helpers';

let launched: LaunchedApp;
let scene: Scene;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
  await openProject(launched.page, scene.project);
  await expect(itemLocator(launched.page, scene.clipB.id)).toBeVisible();
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_timeline_escape_during_drag_restores_item_and_commits_nothing', async () => {
  // Arrange: start dragging B 3 s to the left
  const page = launched.page;
  const item = itemLocator(page, scene.clipB.id);
  const box = await stableBox(item);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 3 * PX_PER_SECOND, y, { steps: 6 });
  expect(await item.evaluate((el) => (el as HTMLElement).style.transform)).not.toBe('');
  // Act
  await page.keyboard.press('Escape');
  await page.mouse.up();
  // Assert: preview gone, project untouched, no undo step
  expect(await item.evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(10_000_000);
  expect((await hook<{ canUndo: boolean }>(page, 'getProjectState')).canUndo).toBe(false);
});
