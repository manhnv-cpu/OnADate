// Owner addition A (2026-11-27) through the real IPC: each way an SRT import is refused or cut short has its own readable message.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose } from '../timeline/timeline-helpers';
import { expectNoticeKey, importSrt, notice, openTextProject, projectCues, SRT_FIXTURE, textProject, tmpFolder, writeFile } from './subtitle-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openTextProject(launched.page, textProject().project);
});
test.afterEach(async () => {
  await dispose(launched);
});

const block = (n: number, time: string, text: string): string => `${n}\n${time}\n${text}\n\n`;
const GOOD = '00:00:01,000 --> 00:00:02,000';

test('test_srt_import_windows_1258_file_shows_the_encoding_message_and_adds_nothing', async () => {
  // Arrange + Act: a file in a legacy code page (OQ-012: UTF-8 or UTF-16 with BOM only)
  await importSrt(launched, SRT_FIXTURE('windows-1258.srt'));
  // Assert
  await expectNoticeKey(launched.page, 'subtitles.error.SRT_ENCODING_UNSUPPORTED');
  await expect(notice(launched.page)).toContainText('UTF-8');
  await expect(notice(launched.page)).toContainText('VNI, TCVN3, Windows-1258'); // the likely Vietnamese cause (UI review M5)
  expect(await projectCues(launched.page)).toEqual([]);
});

test('test_srt_import_300_bad_blocks_lists_200_lines_and_says_at_least_200', async () => {
  // Arrange: 300 blocks with a broken time line, then one good cue
  let content = '';
  for (let i = 1; i <= 300; i++) content += block(i, 'not a time', 'x');
  content += block(301, GOOD, 'Còn lại');
  const path = writeFile(tmpFolder(), 'many-bad.srt', content);
  // Act
  await importSrt(launched, path);
  // Assert: the good cue is in, 200 lines are named (the parser's cap) and the message says "at least 200" (owner decision D6)
  await expectNoticeKey(launched.page, 'subtitles.import.doneWithSkippedAtLeast');
  await expect(notice(launched.page).getByRole('listitem')).toHaveCount(200);
  await expect(notice(launched.page)).toContainText('bỏ qua ít nhất 200 câu lỗi');
  expect(await projectCues(launched.page)).toHaveLength(1);
});

test('test_srt_import_all_bad_file_shows_the_parse_message_with_the_skipped_lines', async () => {
  // Arrange: two blocks, both broken (no valid cue at all)
  const path = writeFile(tmpFolder(), 'all-bad.srt', block(1, 'not a time', 'x') + block(2, '00:00:05,000 --> 00:00:01,000', 'y'));
  // Act
  await importSrt(launched, path);
  // Assert: the parse message, then each skipped block's file line (owner decision D8: lines through `details`)
  await expectNoticeKey(launched.page, 'subtitles.error.SRT_PARSE_ERROR');
  await expect(notice(launched.page).getByRole('listitem')).toHaveText(['Dòng 1: mốc thời gian sai định dạng', 'Dòng 6: thời điểm kết thúc không sau thời điểm bắt đầu']);
  expect(await projectCues(launched.page)).toEqual([]);
});

test('test_srt_import_20001_cues_shows_the_too_many_cues_message', async () => {
  // Arrange: one cue over the cap
  let content = '';
  for (let i = 1; i <= 20_001; i++) content += block(i, '00:00:00,000 --> 00:00:00,001', 'x');
  const path = writeFile(tmpFolder(), 'too-many.srt', content);
  // Act
  await importSrt(launched, path);
  // Assert
  await expectNoticeKey(launched.page, 'subtitles.error.srt-too-many-cues');
  expect(await projectCues(launched.page)).toEqual([]);
});

test('test_srt_import_file_over_10_mib_shows_the_too_large_message', async () => {
  // Arrange: a regular file one byte over the cap
  const path = writeFile(tmpFolder(), 'too-large.srt', Buffer.alloc(10 * 1024 * 1024 + 1, 0x61));
  // Act
  await importSrt(launched, path);
  // Assert
  await expectNoticeKey(launched.page, 'subtitles.error.srt-too-large');
  expect(await projectCues(launched.page)).toEqual([]);
});
