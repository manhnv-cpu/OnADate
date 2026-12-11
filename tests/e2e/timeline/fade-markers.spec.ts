// P14f (UI-09): fades and crossfades are drawn on the timeline clips from the data the project holds (display only, no drag).
// Wedges and ramps are as wide as the fade; the X marker of a crossfade in force selects the clip before it and focuses its crossfade field.
// T-089: the X is a button of the lane, between the two clips (not inside the second clip), so no clip clips its focus ring (crossfade-marker-placement.spec.ts).
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import type { Clip } from '../../../src/shared/project/project-types';
import { makeClip, makeProject, makeTransition } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { currentProject, dispose, dragBy, hook, itemLocator, makeScene, openProject, PX_PER_SECOND, seekRulerTo } from './timeline-helpers';
import type { Scene } from './timeline-helpers';

const US = 1_000_000;
let launched: LaunchedApp;
let scene: Scene;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
});
test.afterEach(async () => {
  await dispose(launched);
});

const widthOf = async (locator: Locator): Promise<number> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not visible');
  return box.width;
};
const moved = (c: Clip, startUs: number): Clip => ({ ...c, timelineStartUs: startUs });

test('test_timeline_video_fade_in_wedge_width_matches_duration', async () => {
  // Arrange: A fades in from black over 1 s
  const page = launched.page;
  const fade = makeTransition({ trackId: scene.v1.id, kind: 'fadeFromBlack', toClipId: scene.clipA.id, durationUs: US });
  await openProject(page, { ...scene.project, transitions: [fade] });
  // Act
  const wedge = itemLocator(page, scene.clipA.id).locator('.timeline-fade.in');
  // Assert: 1 s = 50 px, and B (no fade) has none
  await expect(wedge).toHaveCount(1);
  expect(Math.abs((await widthOf(wedge)) - PX_PER_SECOND)).toBeLessThanOrEqual(1);
  await expect(itemLocator(page, scene.clipB.id).locator('.timeline-fade')).toHaveCount(0);
});

test('test_timeline_audio_clip_fade_ramp_width_matches_duration', async () => {
  // Arrange: a clip on A1 with a 2 s fade in
  const page = launched.page;
  const a1 = scene.project.tracks.find((t) => t.kind === 'audio');
  if (!a1) throw new Error('scene has no audio track');
  const audio = makeClip({ trackId: a1.id, assetId: scene.asset.id, timelineStartUs: 0, sourceOutUs: 4 * US, fadeInUs: 2 * US });
  await openProject(page, { ...scene.project, clips: [...scene.project.clips, audio] });
  // Act
  const ramp = itemLocator(page, audio.id).locator('.timeline-fade.audio.in');
  // Assert: 2 s = 100 px; no out ramp
  await expect(ramp).toHaveCount(1);
  expect(Math.abs((await widthOf(ramp)) - 2 * PX_PER_SECOND)).toBeLessThanOrEqual(1);
  await expect(itemLocator(page, audio.id).locator('.timeline-fade.out')).toHaveCount(0);
});

/** A 0-4 s and B starting `overlapUs` before A ends, with a crossfade of exactly that overlap in force. */
async function openCrossfade(overlapUs: number, extra: Clip[] = []): Promise<{ b: Clip; marker: Locator }> {
  const page = launched.page;
  const b = moved(scene.clipB, 4 * US - overlapUs);
  const xf = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: scene.clipA.id, toClipId: b.id, durationUs: overlapUs });
  await openProject(page, { ...scene.project, clips: [scene.clipA, b, ...extra], transitions: [xf] });
  return { b, marker: page.getByTestId('crossfade-marker') };
}

test('test_timeline_crossfade_marker_click_selects_previous_clip_and_focuses_crossfade_field', async () => {
  // Arrange: A 0-4 s, B 3.5-7.5 s, a 0.5 s crossfade in force
  const page = launched.page;
  const { b, marker } = await openCrossfade(US / 2);
  await expect(marker).toHaveCount(1);
  await expect(marker).toHaveAttribute('aria-label', 'Chồng mờ 0,5 giây với clip trước, bấm để chỉnh');
  const before = await itemLocator(page, b.id).boundingBox();
  // Act
  await marker.click();
  // Assert: A selected (not B), the field of the crossfade has the focus, B did not move
  await expect(itemLocator(page, scene.clipA.id)).toHaveAttribute('aria-pressed', 'true');
  await expect(itemLocator(page, b.id)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('effects-crossfade')).toBeFocused();
  expect(await itemLocator(page, b.id).boundingBox()).toEqual(before);
  expect(await itemLocator(page, b.id).getAttribute('data-start-us')).toBe(String(4 * US - US / 2));
});

for (const key of ['Enter', 'Space']) {
  test(`test_timeline_crossfade_marker_keyboard_${key.toLowerCase()}_selects_previous_clip_and_focuses_crossfade_field`, async () => {
    // Arrange: focus A, Tab once: the X marker right after it is the next stop
    const page = launched.page;
    const { b, marker } = await openCrossfade(US);
    await itemLocator(page, scene.clipA.id).focus();
    await page.keyboard.press('Tab');
    await expect(marker).toBeFocused();
    // Act
    await page.keyboard.press(key);
    // Assert: same result as the click, and B (the clip the marker sits at) is not the one selected
    await expect(itemLocator(page, scene.clipA.id)).toHaveAttribute('aria-pressed', 'true');
    await expect(itemLocator(page, b.id)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('effects-crossfade')).toBeFocused();
  });
}

// @local-only: fails on the GitHub macos-15 runner (100 px drag did not move the clip; suspected short screen, unconfirmed); T-108
test('test_timeline_marker_focused_cmd_z_still_undoes_the_last_edit', { tag: '@local-only' }, async () => {
  // Arrange: a clip C far from the crossfade, dragged 2 s right (one undoable edit), then the X marker takes the focus
  const page = launched.page;
  const c = makeClip({ trackId: scene.v1.id, assetId: scene.asset.id, timelineStartUs: 20 * US });
  const { marker } = await openCrossfade(US / 2, [c]);
  await dragBy(page, itemLocator(page, c.id), 100);
  await expect.poll(async () => (await currentProject(page)).clips.find((x) => x.id === c.id)?.timelineStartUs).not.toBe(20 * US);
  await marker.focus();
  await expect(marker).toBeFocused();
  // Act
  await page.keyboard.press('Meta+z');
  // Assert: the global shortcut reached the window although the marker button has the focus
  await expect.poll(async () => (await currentProject(page)).clips.find((x) => x.id === c.id)?.timelineStartUs).toBe(20 * US);
});

test('test_timeline_marker_focused_key_s_still_splits_the_selected_clip', async () => {
  // Arrange: A selected with the playhead at 1 s inside it, then the X marker (at B's start) takes the focus without changing the selection
  const page = launched.page;
  const { marker } = await openCrossfade(US / 2);
  await seekRulerTo(page, 1);
  await itemLocator(page, scene.clipA.id).click({ position: { x: 20, y: 20 } });
  await expect(itemLocator(page, scene.clipA.id)).toHaveAttribute('aria-pressed', 'true');
  await marker.focus();
  await expect(marker).toBeFocused();
  // Act
  await page.keyboard.press('s');
  // Assert: A was split (3 clips on the timeline instead of 2)
  await expect.poll(async () => (await currentProject(page)).clips.length).toBe(3);
});

test('test_timeline_crossfade_marker_under_12px_overlap_is_12px_wide_and_clickable', async () => {
  // Arrange: 10 px/s and a 0.5 s overlap = 5 px of overlap
  const page = launched.page;
  const { marker } = await openCrossfade(US / 2);
  await hook(page, 'timelineSetZoom', 10);
  await expect(marker).toBeVisible();
  // Act
  const box = await marker.boundingBox();
  await marker.click();
  // Assert: the minimum width wins over the 5 px overlap, and the marker still works
  expect(box?.width).toBe(12);
  await expect(itemLocator(page, scene.clipA.id)).toHaveAttribute('aria-pressed', 'true');
});

test('test_timeline_pointer_on_fade_wedge_reaches_the_clip_and_drags_it', async () => {
  // Arrange: A fades in over 1 s (wedge 0-50 px of A)
  const page = launched.page;
  const fade = makeTransition({ trackId: scene.v1.id, kind: 'fadeFromBlack', toClipId: scene.clipA.id, durationUs: US });
  await openProject(page, { ...scene.project, transitions: [fade] });
  const wedge = await itemLocator(page, scene.clipA.id).locator('.timeline-fade.in').boundingBox();
  if (!wedge) throw new Error('wedge not drawn');
  const [x, y] = [wedge.x + wedge.width / 2, wedge.y + wedge.height / 2];
  // Act: the hit target under the wedge is not the wedge, then a drag that starts on it
  const hitsWedge = await page.evaluate(([px, py]) => document.elementFromPoint(px as number, py as number)?.closest('.timeline-fade') !== null, [x, y]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y, { steps: 6 });
  await page.mouse.move(x + 100, y, { steps: 6 });
  await page.mouse.up();
  // Assert: pointer-events none (nothing hits the wedge), and the clip moved 2 s
  expect(hitsWedge).toBe(false);
  await expect(itemLocator(page, scene.clipA.id)).toHaveAttribute('aria-pressed', 'true');
  expect((await currentProject(page)).clips.find((c) => c.id === scene.clipA.id)?.timelineStartUs).toBe(2 * US);
});

test('test_timeline_stale_crossfade_shows_no_marker', async () => {
  // Arrange: A 0-4 s and B 4-8 s with a 1 s record that does not match their overlap (stale); control: C 20-24 s and D 23-27 s overlap by the 1 s of theirs
  const page = launched.page;
  const a = scene.clipA;
  const b = moved(scene.clipB, 4 * US);
  const c = makeClip({ trackId: scene.v1.id, assetId: scene.asset.id, timelineStartUs: 20 * US });
  const d = makeClip({ trackId: scene.v1.id, assetId: scene.asset.id, timelineStartUs: 23 * US });
  const stale = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: a.id, toClipId: b.id, durationUs: US });
  const live = makeTransition({ trackId: scene.v1.id, kind: 'crossfade', fromClipId: c.id, toClipId: d.id, durationUs: US });
  const project = makeProject({ ...scene.project, clips: [a, b, c, d], transitions: [stale, live] });
  // Act
  await openProject(page, project);
  await expect(itemLocator(page, b.id)).toBeVisible();
  // Assert: only D has a marker
  await expect(page.getByTestId('crossfade-marker')).toHaveCount(1);
  await expect(page.locator(`[data-testid="crossfade-marker"][data-to-clip-id="${d.id}"]`)).toHaveCount(1);
  await expect(page.locator(`[data-testid="crossfade-marker"][data-to-clip-id="${b.id}"]`)).toHaveCount(0);
});
