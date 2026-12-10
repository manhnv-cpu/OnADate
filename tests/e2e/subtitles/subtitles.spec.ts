// FR-017, FR-018, AC-018, AC-019, AC-020 in the real app: import an SRT, edit a cue and see it in the preview, export and import again.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, itemLocator } from '../timeline/timeline-helpers';
import { cue, captureInk, exportSrt, importSrt, notice, openTextProject, projectCues, screenInk, SRT_FIXTURE, textProject, tmpFolder } from './subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

const undoAll = async (page: LaunchedApp['page']): Promise<void> => {
  for (let i = 0; i < 20 && (await page.evaluate(() => (window.__betoTest?.getProjectState?.() as { canUndo: boolean }).canUndo)); i++) await page.getByRole('button', { name: 'Hoàn tác' }).click();
};

test('test_srt_import_100_cues_2_bad_shows_98_and_warns_lines', async () => {
  // Arrange: a project with an empty subtitle track
  const { page } = launched;
  const { project, sub } = textProject();
  await openTextProject(page, project);
  // Act: Import SRT with the AC-018 file (100 blocks, two of them broken)
  await importSrt(launched, SRT_FIXTURE('100-cues-2-bad.srt'));
  // Assert: 98 cues on the track and in the list, and the notice names exactly the two lines that were skipped
  await expect(page.getByTestId('cue-row')).toHaveCount(98);
  const cues = await projectCues(page);
  expect(cues).toHaveLength(98);
  expect(cues.every((c) => c.trackId === sub.id)).toBe(true);
  await expect(notice(page)).toHaveAttribute('data-key', 'subtitles.import.doneWithSkipped');
  const lines = notice(page).getByRole('listitem');
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText('Dòng 146');
  await expect(lines.nth(1)).toContainText('Dòng 282');
  await expect(notice(page)).toContainText('Đã nhập 98 câu phụ đề, bỏ qua 2 câu lỗi'); // "dòng" only for file lines (owner decision D4)
  // One undo step takes all 98 back
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  expect(await projectCues(page)).toEqual([]);
});

test('test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores', async () => {
  // Arrange: one cue at 1-2 s; select it on the timeline so the inspector lists it
  const { page } = launched;
  const { project } = textProject({ cues: (id) => [cue(id, 'Xin chào', 1, 2)] });
  await openTextProject(page, project);
  const original = (await projectCues(page))[0];
  await itemLocator(page, original?.id ?? '').click();
  const row = page.getByTestId('cue-row');
  await expect(row.getByTestId('cue-start')).toHaveValue('00:00:01,000');
  const before = await captureInk(page, 1_500_000);
  expect(before.count).toBeGreaterThan(0);
  expect((await captureInk(page, 5_500_000)).count).toBe(0);
  // Act: new text, then move it to 5-7 s (end first: the end must stay after the start)
  await row.getByTestId('cue-text').fill('Một dòng chữ mới dài hơn nhiều so với lúc đầu');
  await row.getByTestId('cue-text').blur();
  await row.getByTestId('cue-end').fill('00:00:07,000');
  await row.getByTestId('cue-end').blur();
  await row.getByTestId('cue-start').fill('00:00:05,000');
  await row.getByTestId('cue-start').blur();
  // Assert: the project, then the preview (capture path and on-screen draw) show the new text in the new range only
  await expect.poll(async () => (await projectCues(page))[0]).toMatchObject({ text: 'Một dòng chữ mới dài hơn nhiều so với lúc đầu', startUs: 5_000_000, endUs: 7_000_000 });
  const moved = await captureInk(page, 5_500_000);
  expect(moved.count).toBeGreaterThan(0);
  expect(moved.maxX - moved.minX).toBeGreaterThan((before.maxX - before.minX) * 1.5); // longer text, wider
  expect((await captureInk(page, 1_500_000)).count).toBe(0);
  // the screenshot of the canvas has some bright pixels of its own (the UI over the empty picture): the empty frame at 3 s is the baseline
  const empty = await screenInk(page, 3_000_000);
  expect((await screenInk(page, 5_500_000)).count).toBeGreaterThan(empty.count);
  expect(await screenInk(page, 1_500_000)).toEqual(empty);
  // Act: undo everything
  await undoAll(page);
  // Assert: the cue and the preview are as before
  expect((await projectCues(page))[0]).toEqual(original);
  expect(await captureInk(page, 1_500_000)).toEqual(before);
  expect((await captureInk(page, 5_500_000)).count).toBe(0);
  expect((await screenInk(page, 1_500_000)).count).toBeGreaterThan(empty.count);
});

test('test_cue_end_before_start_shows_the_rejection_and_keeps_the_cue', async () => {
  // Arrange
  const { page } = launched;
  const { project } = textProject({ cues: (id) => [cue(id, 'Xin chào', 1, 2)] });
  await openTextProject(page, project);
  const original = (await projectCues(page))[0];
  await itemLocator(page, original?.id ?? '').click();
  // Act: an end time before the start
  const row = page.getByTestId('cue-row');
  await row.getByTestId('cue-end').fill('00:00:00,500');
  await row.getByTestId('cue-end').blur();
  // Assert: the message says what is wrong next to the field (UI review H3), the cue is untouched, the field shows the real time again
  await expect(row.getByRole('alert')).toHaveText('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
  expect((await projectCues(page))[0]).toEqual(original);
  await expect(row.getByTestId('cue-end')).toHaveValue('00:00:02,000');
});

test('test_srt_export_then_reimport_same_cue_list', async () => {
  // Arrange: cues with Vietnamese text, two lines, a time near the hour and a 1 ms cue; out of order in the project on purpose
  const { page } = launched;
  const { project, sub } = textProject({
    cues: (id) => [
      { ...cue(id, 'Dòng thứ hai\nxuống dòng', 3, 4.5), startUs: 3_000_000 },
      cue(id, 'Xin chào các bạn', 0.137, 1.637),
      { ...cue(id, 'Một giờ sau', 3500, 3501), startUs: 3_500_000_000, endUs: 3_501_000_000 },
      { ...cue(id, 'Ngắn', 5, 5), startUs: 5_000_000, endUs: 5_001_000 },
    ],
  });
  await openTextProject(page, project);
  const sent = (await projectCues(page)).map(({ text, startUs, endUs }) => ({ text, startUs, endUs })).sort((a, b) => a.startUs - b.startUs);
  const file = join(tmpFolder(), 'out.srt');
  // Act: export, then open a project with an empty subtitle track and import the file
  await exportSrt(launched, file);
  await expect(notice(page)).toHaveAttribute('data-key', 'subtitles.export.done');
  expect(readFileSync(file, 'utf8')).toBe('1\n00:00:00,137 --> 00:00:01,637\nXin chào các bạn\n\n2\n00:00:03,000 --> 00:00:04,500\nDòng thứ hai\nxuống dòng\n\n3\n00:00:05,000 --> 00:00:05,001\nNgắn\n\n4\n00:58:20,000 --> 00:58:21,000\nMột giờ sau\n');
  const fresh = textProject();
  await openTextProject(page, fresh.project);
  await importSrt(launched, file);
  // Assert: the same list (text and both times), in time order, on the new project's track
  await expect(notice(page)).toHaveAttribute('data-key', 'subtitles.import.done');
  await expect(page.getByTestId('cue-row')).toHaveCount(4);
  const back = await projectCues(page);
  expect(back.map(({ text, startUs, endUs }) => ({ text, startUs, endUs })).sort((a, b) => a.startUs - b.startUs)).toEqual(sent);
  expect(back.every((c) => c.trackId === fresh.sub.id && c.trackId !== sub.id)).toBe(true);
});
