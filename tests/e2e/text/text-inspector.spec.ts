// FR-014 / FR-015 in the real app: add a text at the playhead, change its content and position in the inspector, see it in the
// preview frame, undo it away. Ink = bright pixels in the lower fifth of a frame that has no video.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose } from '../timeline/timeline-helpers';
import { captureInk, openTextProject, textProject } from '../subtitles/subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

const texts = (page: LaunchedApp['page']): Promise<{ text: string; position: { y: number } }[]> =>
  page.evaluate(() => (window.__betoTest?.getProject?.() as { textOverlays: { text: string; position: { y: number } }[] }).textOverlays);

test('test_text_add_edit_content_and_position_shows_in_preview_and_undo_removes_it', async () => {
  // Arrange: a project with an empty text track
  const { page } = launched;
  await openTextProject(page, textProject().project);
  expect(await texts(page)).toEqual([]);
  // Act: add a text, write Vietnamese in it and move it to the lower part of the frame
  await page.getByRole('button', { name: 'Thêm chữ' }).click();
  const content = page.getByTestId('text-content');
  await expect(content).toHaveValue('Văn bản');
  await content.fill('Xin chào Việt Nam');
  await content.blur();
  await page.getByTestId('text-y').fill('90');
  await page.getByTestId('text-y').blur();
  // Assert: the project has it, and the frame (capture path) shows ink there during its 2 s and not after
  await expect.poll(async () => (await texts(page))[0]).toMatchObject({ text: 'Xin chào Việt Nam', position: { y: 0.9 } });
  expect((await captureInk(page, 500_000)).count).toBeGreaterThan(0);
  expect((await captureInk(page, 2_500_000)).count).toBe(0);
  // Act: undo every step (position, content, add)
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Hoàn tác' }).click();
  // Assert: nothing left in the project or in the frame
  expect(await texts(page)).toEqual([]);
  expect((await captureInk(page, 500_000)).count).toBe(0);
});
