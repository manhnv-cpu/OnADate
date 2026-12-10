// Timeline editing in the real app: drag with snap, split with S, ripple delete, Cmd+Z / Cmd+Shift+Z, drop from the bin, virtualisation.
import { expect, test } from '@playwright/test';
import { ASSET_DRAG_MIME } from '../../../src/shared/dnd-mime';
import { snapToFrameUs } from '../../../src/shared/time';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { PX_PER_SECOND, clipsOn, currentProject, dispose, dragBy, itemLocator, makeScene, openProject, seekRulerTo, stableBox } from './timeline-helpers';
import type { Scene } from './timeline-helpers';

let launched: LaunchedApp;
let scene: Scene;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
  await openProject(launched.page, scene.project);
  await expect(itemLocator(launched.page, scene.clipA.id)).toBeVisible();
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_timeline_drag_clip_snaps_to_neighbor_edge', async () => {
  // Arrange: B starts at 10 s; dropping it with its start 5 px (0.1 s) after A's end (4 s) must stick to A's end
  const page = launched.page;
  const dxPx = (4.1 - 10) * PX_PER_SECOND;
  // Act
  await dragBy(page, itemLocator(page, scene.clipB.id), dxPx);
  // Assert: AC-011, B starts exactly at A's end, one undo step, A untouched
  const clips = clipsOn(await currentProject(page), scene.v1.id);
  expect(clips.map((c) => c.id)).toEqual([scene.clipA.id, scene.clipB.id]);
  expect(clips[1]?.timelineStartUs).toBe(4_000_000);
  expect(clips[0]?.timelineStartUs).toBe(0);
  expect(await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { canUndo: boolean }).canUndo)).toBe(true);
});

test('test_timeline_drag_beyond_9px_from_edge_lands_on_frame_grid', async () => {
  // Arrange: 0.3 s (15 px) after A's end: outside the 8 px snap range
  const page = launched.page;
  // Act
  await dragBy(page, itemLocator(page, scene.clipB.id), (4.3 - 10) * PX_PER_SECOND);
  // Assert
  const moved = clipsOn(await currentProject(page), scene.v1.id)[1];
  expect(moved?.timelineStartUs).toBe(snapToFrameUs(moved?.timelineStartUs ?? 0, 30));
  expect(moved?.timelineStartUs).toBeGreaterThan(4_100_000);
});

test('test_timeline_drag_onto_other_clip_is_refused_and_item_springs_back', async () => {
  // Arrange: B dragged 6 s left would sit over A
  const page = launched.page;
  // Act
  await dragBy(page, itemLocator(page, scene.clipB.id), -6 * PX_PER_SECOND - 100);
  // Assert: nothing committed, B back at 10 s, a notice explains
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(10_000_000);
  await expect(page.getByTestId('timeline-notice')).toContainText('chồng');
  await expect(itemLocator(page, scene.clipB.id)).toHaveAttribute('data-start-us', '10000000');
});

test('test_timeline_trim_end_handle_shortens_clip_by_dragged_frames', async () => {
  // Arrange: grab A's right trim handle and move it 1 s (50 px) left
  const page = launched.page;
  const handle = itemLocator(page, scene.clipA.id).getByTestId('trim-end');
  const box = await handle.boundingBox();
  if (!box) throw new Error('handle not visible');
  // Act
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 25, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width / 2 - PX_PER_SECOND, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  // Assert: sourceOut moved back by ~1 s on the frame grid, start unchanged
  const a = (await currentProject(page)).clips.find((c) => c.id === scene.clipA.id);
  expect(a?.timelineStartUs).toBe(0);
  expect(a?.sourceOutUs).toBeGreaterThan(2_900_000);
  expect(a?.sourceOutUs).toBeLessThan(3_100_000);
});

test('test_timeline_split_key_S_creates_two_clips', async () => {
  // Arrange: select A, put the playhead at 2 s
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  await seekRulerTo(page, 2);
  // Act
  await page.keyboard.press('s');
  // Assert: AC-013, two clips, sourceOut(first) = sourceIn(second)
  const clips = clipsOn(await currentProject(page), scene.v1.id);
  expect(clips).toHaveLength(3);
  expect(clips[0]?.timelineStartUs).toBe(0);
  expect(clips[1]?.timelineStartUs).toBe(2_000_000);
  expect(clips[0]?.sourceOutUs).toBe(2_000_000);
  expect(clips[1]?.sourceInUs).toBe(2_000_000);
  expect(clips[1]?.sourceOutUs).toBe(4_000_000);
});

test('test_timeline_delete_key_with_ripple_closes_the_gap', async () => {
  // Arrange: ripple on; A (0..4 s) selected, B at 10 s
  const page = launched.page;
  await page.getByTestId('timeline-ripple').click();
  await expect(page.getByTestId('timeline-ripple')).toHaveAttribute('aria-pressed', 'true');
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  // Act
  await page.keyboard.press('Delete');
  // Assert: AC-014, B moved left by A's length
  const clips = clipsOn(await currentProject(page), scene.v1.id);
  expect(clips.map((c) => c.id)).toEqual([scene.clipB.id]);
  expect(clips[0]?.timelineStartUs).toBe(6_000_000);
});

test('test_timeline_drag_survives_lost_pointer_capture_mid_drag', async () => {
  // Arrange: Chromium can drop pointer capture mid-drag (seen in 2 of ~120 runs: `lostpointercapture`, then pointerup on the lane).
  // Reproduce it by releasing the capture ourselves after the first moves.
  const page = launched.page;
  const item = itemLocator(page, scene.clipB.id);
  await page.evaluate(() => window.addEventListener('pointerdown', (e) => Object.assign(window, { __pid: e.pointerId }), true));
  const box = await stableBox(item);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  // Act
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 5 });
  await page.evaluate((id) => document.querySelector(`[data-item-id="${id}"]`)?.releasePointerCapture((window as unknown as { __pid: number }).__pid), scene.clipB.id);
  await page.mouse.move(x + (4.1 - 10) * PX_PER_SECOND, y, { steps: 5 });
  await page.mouse.up();
  // Assert: the drag still ends where the pointer was released, snapped to A's end
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(4_000_000);
});

test('test_timeline_cmd_z_undoes_last_move', async () => {
  // Arrange: move B (snaps to 4 s)
  const page = launched.page;
  await dragBy(page, itemLocator(page, scene.clipB.id), (4.1 - 10) * PX_PER_SECOND);
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(4_000_000);
  // Act
  await page.keyboard.press('Meta+z');
  // Assert: AC-007 in the UI, then Cmd+Shift+Z brings it back
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(10_000_000);
  await page.keyboard.press('Meta+Shift+z');
  expect(clipsOn(await currentProject(page), scene.v1.id)[1]?.timelineStartUs).toBe(4_000_000);
});

test('test_timeline_track_lock_blocks_drag_and_add_track_button_adds_track', async () => {
  // Arrange
  const page = launched.page;
  const tracksBefore = (await currentProject(page)).tracks.length;
  // Act
  await page.getByRole('button', { name: 'Khoá track V1' }).click();
  await dragBy(page, itemLocator(page, scene.clipB.id), -100);
  await page.getByRole('group', { name: 'Thao tác dòng thời gian' }).getByRole('button', { name: '+ Track video', exact: true }).click();
  // Assert
  const p = await currentProject(page);
  expect(p.tracks.find((t) => t.id === scene.v1.id)?.locked).toBe(true);
  expect(clipsOn(p, scene.v1.id)[1]?.timelineStartUs).toBe(10_000_000);
  expect(p.tracks).toHaveLength(tracksBefore + 1);
});

test('test_timeline_drag_onto_locked_track_stays_on_origin_track', async () => {
  // Arrange: lock V2, then drag B from V1 down onto V2's row (64 px lower) and 2 s left
  const page = launched.page;
  await page.getByRole('button', { name: 'Khoá track V2' }).click();
  // Act
  await dragBy(page, itemLocator(page, scene.clipB.id), -2 * PX_PER_SECOND, 64);
  // Assert: B moved in time but stayed on V1; V2 got nothing
  const p = await currentProject(page);
  expect(clipsOn(p, scene.v2.id)).toHaveLength(0);
  const b = p.clips.find((c) => c.id === scene.clipB.id);
  expect(b?.trackId).toBe(scene.v1.id);
  expect(b?.timelineStartUs).toBeLessThan(10_000_000);
});

test('test_timeline_drop_asset_on_locked_track_is_refused_with_notice', async () => {
  const page = launched.page;
  await page.getByRole('button', { name: 'Khoá track V2' }).click();
  const box = await page.locator(`[data-testid="track-lane"][data-track-id="${scene.v2.id}"]`).boundingBox();
  if (!box) throw new Error('lane not visible');
  await page.evaluate(
    ({ mime, assetId, trackId, x, y }) => {
      const el = document.querySelector(`[data-testid="track-lane"][data-track-id="${trackId}"]`);
      const dataTransfer = new DataTransfer();
      dataTransfer.setData(mime, assetId);
      for (const type of ['dragover', 'drop']) el?.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: x, clientY: y }));
    },
    { mime: ASSET_DRAG_MIME, assetId: scene.asset.id, trackId: scene.v2.id, x: box.x + 300, y: box.y + box.height / 2 },
  );
  expect(clipsOn(await currentProject(page), scene.v2.id)).toHaveLength(0);
  await expect(page.getByTestId('timeline-notice')).toContainText('khoá');
});

test('test_timeline_drop_asset_from_bin_places_clip_at_snapped_start', async () => {
  // Arrange: the bin sets ASSET_DRAG_MIME on dragstart; replay its dragover + drop on V2's lane at ~6 s
  const page = launched.page;
  const lane = page.locator(`[data-testid="track-lane"][data-track-id="${scene.v2.id}"]`);
  const box = await lane.boundingBox();
  if (!box) throw new Error('lane not visible');
  // Act
  await page.evaluate(
    ({ mime, assetId, trackId, x, y }) => {
      const el = document.querySelector(`[data-testid="track-lane"][data-track-id="${trackId}"]`);
      const dataTransfer = new DataTransfer();
      dataTransfer.setData(mime, assetId);
      for (const type of ['dragover', 'drop']) el?.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: x, clientY: y }));
    },
    { mime: ASSET_DRAG_MIME, assetId: scene.asset.id, trackId: scene.v2.id, x: box.x + 6.02 * PX_PER_SECOND, y: box.y + box.height / 2 },
  );
  // Assert: AC-011, start on the 30 fps grid, source = the whole asset
  const placed = clipsOn(await currentProject(page), scene.v2.id);
  expect(placed).toHaveLength(1);
  expect(placed[0]?.timelineStartUs).toBe(snapToFrameUs(6_020_000, 30));
  expect([placed[0]?.sourceInUs, placed[0]?.sourceOutUs]).toEqual([0, 10_000_000]);
});

test('test_timeline_200_clips_renders_only_items_in_viewport', async () => {
  // Arrange: 200 clips on 4 tracks over ~60 minutes
  const page = launched.page;
  const asset = makeAsset({ fingerprint: { sizeBytes: 1, headTailSha256: 'b'.repeat(64), durationUs: 17_000_000 } });
  asset.probe.durationUs = 17_000_000;
  const tracks = Array.from({ length: 4 }, (_, i) => makeTrack('video', { order: i, name: `V${i + 1}` }));
  const clips = tracks.flatMap((t) => Array.from({ length: 50 }, (_, i) => makeClip({ trackId: t.id, assetId: asset.id, timelineStartUs: i * 72_000_000, sourceOutUs: 17_000_000 })));
  // Act
  await openProject(page, makeProject({ assets: [asset], tracks, clips }));
  await expect(page.getByTestId('timeline-item').first()).toBeVisible();
  // Assert: far fewer DOM items than clips
  expect(await page.getByTestId('timeline-item').count()).toBeLessThan(40);
  expect((await currentProject(page)).clips).toHaveLength(200);
});
