// T-089 fix round 1 (review M2): the crossfade X after edits. It is derived from the project (view model), so it must follow the clip it sits at when
// both clips shift together, disappear when an edit breaks the "overlap = duration" rule, stay put when a trim leaves the overlap alone, and be
// back exactly after undo.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { makeClip, makeTransition } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, dragBy, itemLocator, makeScene, openProject, PX_PER_SECOND } from './timeline-helpers';
import type { Scene } from './timeline-helpers';

const US = 1_000_000;
let launched: LaunchedApp;
let scene: Scene;
let marker: Locator;
let page: Page;
const ids = { c: '', b: '' };

/** C 0-2 s, A 3-7 s, B 6-10 s, a 1 s crossfade A -> B (A ends at 7 s, B starts at 6 s). */
test.beforeEach(async () => {
  launched = await launchApp();
  page = launched.page;
  scene = makeScene();
  const c = makeClip({ trackId: scene.v1.id, assetId: scene.asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 2 * US });
  const a = { ...scene.clipA, timelineStartUs: 3 * US };
  const b = { ...scene.clipB, timelineStartUs: 6 * US };
  const xf = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: a.id, toClipId: b.id, durationUs: US });
  await openProject(page, { ...scene.project, clips: [c, a, b], transitions: [xf] });
  ids.c = c.id;
  ids.b = b.id;
  scene = { ...scene, clipA: a, clipB: b };
  marker = page.getByTestId('crossfade-marker');
  await expect(marker).toBeVisible();
});
test.afterEach(async () => {
  await dispose(launched);
});

const xOf = async (l: Locator): Promise<number> => (await l.boundingBox())?.x ?? Number.NaN;
const widthOf = async (l: Locator): Promise<number> => (await l.boundingBox())?.width ?? Number.NaN;

test('test_crossfadeMarker_follows_clip_B_when_a_ripple_delete_shifts_both_clips_and_returns_on_undo', async () => {
  // Arrange
  const clipB = itemLocator(page, ids.b);
  const before = await xOf(marker);
  expect(Math.abs(before - (await xOf(clipB)))).toBeLessThanOrEqual(1);
  // Act: ripple on, delete C (2 s): A and B move 2 s = 100 px left, the overlap is unchanged
  await page.getByTestId('timeline-ripple').click();
  await itemLocator(page, ids.c).click({ position: { x: 20, y: 20 } });
  await page.getByRole('group', { name: 'Thao tác dòng thời gian' }).getByRole('button', { name: 'Xoá', exact: true }).click();
  // Assert: the X is still at B's start, 100 px further left, same width
  await expect.poll(async () => Math.round(before - (await xOf(marker)))).toBe(2 * PX_PER_SECOND);
  expect(Math.abs((await xOf(marker)) - (await xOf(clipB)))).toBeLessThanOrEqual(1);
  expect(Math.abs((await widthOf(marker)) - PX_PER_SECOND)).toBeLessThanOrEqual(1);
  // Act: undo
  await page.keyboard.press('Meta+z');
  // Assert: back where it was
  await expect.poll(async () => Math.round(await xOf(marker))).toBe(Math.round(before));
});

test('test_crossfadeMarker_disappears_when_moving_B_breaks_the_overlap_and_is_back_on_undo', async () => {
  // Arrange
  const clipB = itemLocator(page, ids.b);
  const before = await xOf(marker);
  // Act: B 1 s to the right: overlap is no longer the 1 s of the record
  await dragBy(page, clipB, PX_PER_SECOND);
  // Assert: no X left behind at the old place
  await expect(marker).toHaveCount(0);
  // Act
  await page.keyboard.press('Meta+z');
  // Assert: the X is back at B's (restored) start
  await expect(marker).toHaveCount(1);
  expect(Math.abs((await xOf(marker)) - before)).toBeLessThanOrEqual(1);
  expect(Math.abs((await xOf(marker)) - (await xOf(clipB)))).toBeLessThanOrEqual(1);
});

test('test_crossfadeMarker_stays_put_when_the_start_of_A_is_trimmed_and_after_undo', async () => {
  // Arrange: trimming A's IN edge does not touch the overlap (A still ends at 7 s)
  const a = itemLocator(page, scene.clipA.id);
  const before = await xOf(marker);
  // Act
  await dragBy(page, a.getByTestId('trim-start'), PX_PER_SECOND / 2);
  await expect.poll(async () => (await a.getAttribute('data-start-us')) ?? '').toBe(String(3 * US + US / 2));
  // Assert
  expect(Math.abs((await xOf(marker)) - before)).toBeLessThanOrEqual(1);
  expect(Math.abs((await widthOf(marker)) - PX_PER_SECOND)).toBeLessThanOrEqual(1);
  // Act + Assert: undo keeps it there too
  await page.keyboard.press('Meta+z');
  await expect(a).toHaveAttribute('data-start-us', String(3 * US));
  expect(Math.abs((await xOf(marker)) - before)).toBeLessThanOrEqual(1);
});
