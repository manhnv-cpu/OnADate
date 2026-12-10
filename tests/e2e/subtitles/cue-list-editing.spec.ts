// The cue list in the real app (fix round 1 of phase 10b): rows a screen reader can tell apart (UI review H2), inline time messages (H3),
// a start typed past the end moves the cue (owner decision D5), focus after delete/add (M7), and a notice that stays with its track (H1).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeProject, makeTrack } from '../../support/project-builder';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, itemLocator } from '../timeline/timeline-helpers';
import { cue, importSrt, notice, openTextProject, projectCues, textProject, tmpFolder, writeFile } from './subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

/** Opens a project with cues on S1 and selects the cue at `select` (0-based) on the timeline, so the inspector lists them. */
async function openCues(page: Page, cues: [string, number, number][], select = 0): Promise<string[]> {
  const { project } = textProject({ cues: (id) => cues.map(([text, s, e]) => cue(id, text, s, e)) });
  await openTextProject(page, project);
  const ids = (await projectCues(page)).sort((a, b) => a.startUs - b.startUs).map((c) => c.id);
  await itemLocator(page, ids[select] ?? '').click();
  await expect(page.getByTestId('cue-row')).toHaveCount(cues.length);
  return ids;
}
const field = (page: Page, cueId: string, testId: string) => page.locator(`[data-cue-id="${cueId}"] [data-testid="${testId}"]`);

test('test_cue_rows_have_unique_names_and_the_selected_row_is_marked', async () => {
  // Arrange + Act: three cues, the second one selected
  const { page } = launched;
  await openCues(page, [['Một', 1, 2], ['Hai', 3, 4], ['Ba', 5, 6]], 1);
  // Assert: each row and each delete button is named after its cue; only the selected row is "current"
  await expect(page.getByRole('listitem', { name: 'Câu 1, bắt đầu 00:00:01,000: Một' })).toHaveCount(1);
  await expect(page.getByRole('listitem', { name: 'Câu 2, bắt đầu 00:00:03,000: Hai' })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-testid="cue-row"][aria-current="true"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Xoá câu 3, bắt đầu 00:00:05,000' })).toHaveCount(1);
});

test('test_cue_invalid_timecode_shows_an_inline_message_and_keeps_the_typed_text', async () => {
  // Arrange
  const { page } = launched;
  const [id = ''] = await openCues(page, [['Một', 1, 2]]);
  const before = await projectCues(page);
  // Act
  await field(page, id, 'cue-start').fill('1:2:3:4');
  await field(page, id, 'cue-start').blur();
  // Assert: the text stays as typed, marked invalid, with a visible message naming the format; the cue is unchanged
  await expect(field(page, id, 'cue-start')).toHaveValue('1:2:3:4');
  await expect(field(page, id, 'cue-start')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('cue-row').getByRole('alert')).toContainText('00:01:05,250');
  expect(await projectCues(page)).toEqual(before);
});

test('test_cue_timecode_is_marked_invalid_only_after_leaving_the_field_and_keeps_the_focus_ring', async () => {
  // Arrange (UI review N2, rule R9: no error while the user is still typing)
  const { page } = launched;
  const [id = ''] = await openCues(page, [['Một', 1, 2]]);
  const start = field(page, id, 'cue-start');
  // Act: a timecode half typed (the milliseconds are still missing), still in the field
  await start.fill('00:00:01,');
  // Assert: not invalid yet
  await expect(start).not.toHaveAttribute('aria-invalid', 'true');
  // Act: leave the field, then come back to it
  await start.blur();
  await expect(start).toHaveAttribute('aria-invalid', 'true');
  await start.focus();
  // Assert: the invalid state is the border colour; the outline is still the browser's focus ring, not the red line
  await expect(start).toHaveCSS('border-top-color', 'rgb(255, 162, 148)');
  expect(await start.evaluate((el) => getComputedStyle(el).outlineColor)).not.toBe('rgb(255, 162, 148)');
});

test('test_cue_end_before_start_shows_the_message_in_the_row_and_start_past_end_moves_the_cue', async () => {
  // Arrange: a cue at 1-2 s
  const { page } = launched;
  const [id = ''] = await openCues(page, [['Một', 1, 2]]);
  // Act: an end before the start
  await field(page, id, 'cue-end').fill('00:00:00,500');
  await field(page, id, 'cue-end').blur();
  // Assert: refused, said next to the field (not only at the top of the panel), the field shows the real end again
  await expect(page.getByTestId('cue-row').getByRole('alert')).toHaveText('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
  await expect(field(page, id, 'cue-end')).toHaveValue('00:00:02,000');
  // Act: a start past the end
  await field(page, id, 'cue-start').fill('00:00:05,000');
  await field(page, id, 'cue-start').blur();
  // Assert: the cue moved to 5-6 s (same 1 s duration) and the row message is gone
  await expect.poll(async () => (await projectCues(page))[0]).toMatchObject({ startUs: 5_000_000, endUs: 6_000_000 });
  await expect(page.getByTestId('cue-row').getByRole('alert')).toHaveCount(0);
});

test('test_cue_delete_moves_focus_to_the_next_row_and_add_focuses_the_new_text', async () => {
  // Arrange: two cues, the first selected
  const { page } = launched;
  const [first = '', second = ''] = await openCues(page, [['Một', 1, 2], ['Hai', 3, 4]]);
  // Act: delete the first with the keyboard-reachable button
  await page.getByRole('button', { name: 'Xoá câu 1, bắt đầu 00:00:01,000' }).click();
  // Assert: focus is on the start field of the row that took its place
  await expect(field(page, second, 'cue-start')).toBeFocused();
  expect((await projectCues(page)).map((c) => c.id)).toEqual([second]);
  // Act: delete the last one
  await page.getByRole('button', { name: 'Xoá câu 1, bắt đầu 00:00:03,000' }).click();
  // Assert: focus falls on the list heading, not the page body
  await expect(page.getByTestId('cue-list-heading')).toBeFocused();
  // Act: add a cue
  await page.getByRole('button', { name: '+ Thêm câu' }).click();
  // Assert: the new cue's text field has the focus, with "Phụ đề mới" selected so typing replaces it (UI review N5)
  const added = (await projectCues(page))[0]?.id ?? '';
  expect(added).not.toBe(first);
  await expect(field(page, added, 'cue-text')).toBeFocused();
  await page.keyboard.type('Xin chào');
  await expect(field(page, added, 'cue-text')).toHaveValue('Xin chào');
});

test('test_subtitle_notice_stays_with_its_track_and_is_cleared_on_another_track', async () => {
  // Arrange: two subtitle tracks with a cue each
  const { page } = launched;
  const s1 = makeTrack('subtitle', { order: 1, name: 'S1' });
  const s2 = makeTrack('subtitle', { order: 2, name: 'S2' });
  const project = makeProject({ name: 'two tracks', tracks: [makeTrack('text', { order: 0 }), s1, s2], subtitleCues: [cue(s1.id, 'Một', 1, 2), cue(s2.id, 'Hai', 3, 4)] });
  await openTextProject(page, project);
  const [c1, c2] = [project.subtitleCues[0]?.id ?? '', project.subtitleCues[1]?.id ?? ''];
  // Act: import one cue at 10-11 s into S1 (the first subtitle track; clear of the cue we click later), then look at S2
  await importSrt(launched, writeFile(tmpFolder(), 'one.srt', '1\n00:00:10,000 --> 00:00:11,000\nMười\n'));
  await expect(notice(page)).toHaveAttribute('data-key', 'subtitles.import.done');
  await itemLocator(page, c2).click();
  // Assert: S2 does not show S1's import result, and coming back to S1 does not bring it back
  await expect(page.getByTestId('subtitle-inspector')).toContainText('S2');
  await expect(notice(page)).toHaveCount(0);
  await itemLocator(page, c1).click();
  await expect(page.getByTestId('subtitle-inspector')).toContainText('S1');
  await expect(notice(page)).toHaveCount(0);
});
