// T-089 fix round 1 (review M1): stacking inside the timeline. A clip dragged onto another track must stay on top of that track's clips (the red
// "does not fit" cue is only readable if it is not covered), and the sticky track header must stay above everything that scrolls under it, the
// crossfade X (z 3) included.
import { expect, test } from '@playwright/test';
import { makeClip, makeTransition } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, itemLocator, makeScene, openProject } from './timeline-helpers';

const US = 1_000_000;
let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => dispose(launched));

test('test_timeline_clip_dragged_over_a_clip_of_another_track_paints_above_it_and_shows_the_invalid_cue', async () => {
  // Arrange: V1 holds A (0-4 s), V2 holds C (0-4 s): dropping A straight down on V2 overlaps C
  const { page } = launched;
  const scene = makeScene();
  const c = makeClip({ trackId: scene.v2.id, assetId: scene.asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4 * US });
  await openProject(page, { ...scene.project, clips: [scene.clipA, c] });
  const a = itemLocator(page, scene.clipA.id);
  await expect(itemLocator(page, c.id)).toBeVisible();
  const [boxA, boxC] = await Promise.all([a.boundingBox(), itemLocator(page, c.id).boundingBox()]);
  if (!boxA || !boxC) throw new Error('clips not visible');
  const [x, y] = [boxA.x + boxA.width / 2, boxA.y + boxA.height / 2];
  const dy = boxC.y - boxA.y;
  // Act: press on A, move it onto V2 and hold
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 6 });
  await page.mouse.move(x, y + dy, { steps: 6 });
  const top = await page.evaluate(([px, py]) => {
    const item = document.elementFromPoint(px as number, py as number)?.closest<HTMLElement>('.timeline-item');
    return { id: item?.dataset.itemId ?? null, invalid: item?.hasAttribute('data-invalid') ?? false };
  }, [x, y + dy]);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  // Assert: the dragged clip is the topmost thing there, and it carries the invalid cue
  expect(top).toEqual({ id: scene.clipA.id, invalid: true });
});

test('test_timeline_crossfade_marker_scrolled_under_the_track_header_stays_below_the_header', async () => {
  // Arrange: A 0-4 s, B 3-7 s with a 1 s crossfade (X at 3 s = 150 px into the lane), a far clip so the lane can scroll
  const { page } = launched;
  const scene = makeScene();
  const b = { ...scene.clipB, timelineStartUs: 3 * US };
  const far = makeClip({ trackId: scene.v1.id, assetId: scene.asset.id, timelineStartUs: 40 * US, sourceInUs: 0, sourceOutUs: 4 * US });
  const xf = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: scene.clipA.id, toClipId: b.id, durationUs: US });
  await openProject(page, { ...scene.project, clips: [scene.clipA, b, far], transitions: [xf] });
  const marker = page.getByTestId('crossfade-marker');
  await expect(marker).toBeVisible();
  // Act: scroll 250 px right, so the X (150-200 px into the lane) lies under the 160 px sticky header
  await page.getByTestId('timeline-scroll').evaluate((el) => void (el.scrollLeft = 250));
  await expect.poll(() => page.getByTestId('timeline-scroll').evaluate((el) => el.scrollLeft)).toBe(250);
  const box = await marker.boundingBox();
  if (!box) throw new Error('marker not laid out');
  const hit = await page.evaluate(([px, py]) => {
    const el = document.elementFromPoint(px as number, py as number);
    return { header: el?.closest('.timeline-header') !== null, marker: el?.closest('[data-testid="crossfade-marker"]') !== null };
  }, [box.x + box.width / 2, box.y + box.height / 2]);
  // Assert: the header is what is on top at the X's position
  expect(hit).toEqual({ header: true, marker: false });
});
