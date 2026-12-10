// T-089 (UI review High 1 + Medium 5): the crossfade X is a button of the track lane, placed between the two clips of the crossfade, not a child
// of the second clip. So no `overflow: hidden` clips its focus ring, it does not sit on the clip label, and it is not a button nested in a role=button.
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { makeTransition } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, itemLocator, makeScene, openProject } from './timeline-helpers';
import type { Scene } from './timeline-helpers';

const US = 1_000_000;
let launched: LaunchedApp;
let scene: Scene;
let marker: Locator;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
  const { page } = launched;
  // A 0-4 s, B 3 s-7 s (1 s overlap), a 1 s crossfade in force
  const b = { ...scene.clipB, timelineStartUs: 3 * US };
  const xf = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: scene.clipA.id, toClipId: b.id, durationUs: US });
  await openProject(page, { ...scene.project, clips: [scene.clipA, b], transitions: [xf] });
  scene = { ...scene, clipB: b };
  marker = page.getByTestId('crossfade-marker');
  await expect(marker).toBeVisible();
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_crossfadeMarker_is_a_lane_button_not_a_child_of_either_clip', async () => {
  // Arrange + Act
  const nested = await marker.evaluate((el) => el.closest('.timeline-item') !== null);
  const parentIsLane = await marker.evaluate((el) => el.parentElement?.classList.contains('timeline-lane') === true);
  // Assert
  expect(nested).toBe(false);
  expect(parentIsLane).toBe(true);
  await expect(marker).toHaveAttribute('data-to-clip-id', scene.clipB.id);
});

test('test_crossfadeMarker_tab_order_is_clip_A_then_the_X_then_clip_B', async () => {
  // Arrange
  const { page } = launched;
  await itemLocator(page, scene.clipA.id).focus();
  // Act + Assert
  await page.keyboard.press('Tab');
  await expect(marker).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(itemLocator(page, scene.clipB.id)).toBeFocused();
});

test('test_crossfadeMarker_focus_ring_is_not_clipped_by_any_ancestor', async () => {
  // Arrange: the ring is 2 px outline + 2 px offset = 4 px around the button; focus it with the keyboard so :focus-visible applies
  const { page } = launched;
  await itemLocator(page, scene.clipA.id).focus();
  await page.keyboard.press('Tab');
  await expect(marker).toBeFocused();
  // Act: every ancestor that clips its overflow must still contain the whole ring
  const clipped = await marker.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const ring = { left: r.left - 4, top: r.top - 4, right: r.right + 4, bottom: r.bottom + 4 };
    const bad: string[] = [];
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p);
      if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
      const b = p.getBoundingClientRect();
      if (ring.left < b.left || ring.top < b.top || ring.right > b.right || ring.bottom > b.bottom) bad.push(p.className || p.tagName);
    }
    return bad;
  });
  // Assert
  expect(clipped).toEqual([]);
});

test('test_crossfadeMarker_does_not_cover_the_label_of_the_clip_it_sits_on', async () => {
  // Arrange
  const label = itemLocator(launched.page, scene.clipB.id).locator('.timeline-item-label');
  // Act
  const [m, l] = await Promise.all([marker.boundingBox(), label.boundingBox()]);
  // Assert: the X starts below the label line
  expect(m?.y ?? 0).toBeGreaterThanOrEqual((l?.y ?? 0) + (l?.height ?? 0) - 0.5);
});

test('test_crossfadeMarker_sits_over_the_overlap_between_the_two_clips', async () => {
  // Arrange
  const { page } = launched;
  const [m, a, b] = await Promise.all([marker.boundingBox(), itemLocator(page, scene.clipA.id).boundingBox(), itemLocator(page, scene.clipB.id).boundingBox()]);
  // Act + Assert: from B's start (3 s) to A's end (4 s) = 50 px
  expect(Math.abs((m?.x ?? 0) - (b?.x ?? -99))).toBeLessThanOrEqual(1);
  expect(Math.abs((m?.width ?? 0) - ((a?.x ?? 0) + (a?.width ?? 0) - (b?.x ?? 0)))).toBeLessThanOrEqual(1);
});
