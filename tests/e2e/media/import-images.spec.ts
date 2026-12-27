// T-111 phase 05 s3: import still pictures through the media bin (FR-005 AC 1-2). A JPEG and a PNG show up with the IMAGE badge and no
// duration, and dropping one on V1 places a 3 s clip on the frame grid; the audio track refuses a picture.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures } from '../support/media-import';
import { dropAssetOnTrack } from '../integration/integration-helpers';
import { createViaUi, disposeApp, getProject, startDialog } from '../project/project-helpers';

const JPG = 'img-landscape-4000x3000.jpg';
const PNG = 'img-square-alpha.png';
let launched: LaunchedApp;
test.setTimeout(120_000);
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => {
  await disposeApp(launched);
});

test('test_importImages_jpg_png_appear_with_IMAGE_badge_and_drop_on_V1_as_3s_clip', { tag: '@media' }, async () => {
  // Arrange: a new 16:9 30 fps project
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  await createViaUi(page, { name: 'Ảnh tĩnh', aspect: '16:9', fps: 30 });
  // Act: import both pictures through the bin
  await importFixtures(launched, [JPG, PNG]);
  // Assert: two rows, each with the IMAGE badge, no duration, no job bar (a picture has no proxy)
  const rows = page.getByTestId('media-asset');
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  for (const row of await rows.all()) {
    await expect(row).toContainText('IMAGE');
    await expect(row).not.toContainText(/\d+:\d{2}/);
    await expect(row.getByRole('progressbar')).toHaveCount(0);
  }
  const project = await getProject(page);
  const jpg = project?.assets.find((a) => a.originalPath === fixturePath(JPG));
  const png = project?.assets.find((a) => a.originalPath === fixturePath(PNG));
  const tracks = [...(project?.tracks ?? [])].sort((a, b) => a.order - b.order);
  const v1 = tracks.find((t) => t.kind === 'video');
  const a1 = tracks.find((t) => t.kind === 'audio');
  if (!jpg || !png || !v1 || !a1) throw new Error('imported assets or tracks missing');
  expect([jpg.kind, png.kind]).toEqual(['image', 'image']);
  // Act: drop the JPEG on V1, the PNG after it; try the audio track with the JPEG
  await dropAssetOnTrack(page, jpg.id, v1.id);
  await expect.poll(async () => (await getProject(page))?.clips.length).toBe(1);
  await dropAssetOnTrack(page, png.id, v1.id, 4 * 50); // 4 s at 50 px/s
  await expect.poll(async () => (await getProject(page))?.clips.length).toBe(2);
  await dropAssetOnTrack(page, jpg.id, a1.id);
  // Assert: both are 3 s on the frame grid on V1, nothing landed on A1, the refusal is told
  const clips = [...((await getProject(page))?.clips ?? [])].sort((a, b) => a.timelineStartUs - b.timelineStartUs);
  expect(clips.map((c) => [c.trackId, c.assetId, c.sourceInUs, c.sourceOutUs])).toEqual([
    [v1.id, jpg.id, 0, 3_000_000],
    [v1.id, png.id, 0, 3_000_000],
  ]);
  expect(clips[1]?.timelineStartUs).toBeGreaterThanOrEqual(3_000_000);
  await expect(page.getByTestId('timeline-notice')).toBeVisible();
});
