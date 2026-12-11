// AC-032 (progress, cancel), AC-033 (ffmpeg killed), D1 (quit while exporting) and the S-01 payload rule, on the real app with a real
// 60 s project (6 clips of the coded fixture = 3 video segments). The dialog and the save-dialog stub are driven like a user would.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { callMainHook, closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { loadCleanProject } from '../support/media-import';
import { entriesOf, ffmpegPids, getProject, openSixtySecondProject, outputFolder, percentNow as ratioNow, powerBlocks, recordJobEvents, recordedEvents, startExport, tmpEntries, waitForPercent } from './export-helpers';

test.setTimeout(240_000);
let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openSixtySecondProject(launched);
});
test.afterEach(async () => {
  await loadCleanProject(launched.page); // an export that finished made the project dirty (lastExport): do not wait at the close guard
  await closeApp(launched);
});

test('test_export_progress_ge_1_per_s_cancel_at_50pct_stops_le_2s_no_part_no_segment_files', { tag: '@media' }, async () => {
  // Arrange
  const { page } = launched;
  const dir = outputFolder();
  await recordJobEvents(page);
  // Act: start, wait for half, cancel
  await startExport(launched, join(dir, 'cancel.mp4'));
  await waitForPercent(page, 50);
  const t0 = Date.now();
  await page.getByTestId('export-cancel').click();
  await expect(page.getByTestId('export-cancelled')).toBeVisible({ timeout: 2000 });
  const stoppedAfterMs = Date.now() - t0;
  // Assert: progress arrived at least once a second, the cancel took <= 2 s, nothing is left behind, nothing is still running
  const events = (await recordedEvents(page)).progress.filter((e) => e.kind === 'export');
  const spanSec = ((events.at(-1)?.t ?? 0) - (events[0]?.t ?? 0)) / 1000;
  expect(events.length).toBeGreaterThanOrEqual(Math.max(2, Math.floor(spanSec)));
  expect(stoppedAfterMs).toBeLessThanOrEqual(2000);
  expect(entriesOf(dir)).toEqual([]);
  expect(await powerBlocks(launched)).toBe(0);
  await expect.poll(() => tmpEntries(launched)).toEqual([]);
  await expect.poll(() => ffmpegPids(launched)).toEqual([]);
  expect((await getProject(page)).lastExport).toBeNull();
});

test('test_export_ffmpeg_sigkill_shows_FFMPEG_CRASHED_ui_responsive_project_unchanged_can_reexport', { tag: '@media' }, async () => {
  // Arrange
  const { page } = launched;
  const dir = outputFolder();
  const before = JSON.stringify(await getProject(page));
  await startExport(launched, join(dir, 'killed.mp4'));
  await waitForPercent(page, 5);
  const pids = await ffmpegPids(launched);
  expect(pids.length).toBeGreaterThan(0);
  // Act: kill the running ffmpeg from outside
  for (const pid of pids) process.kill(pid, 'SIGKILL');
  // Assert: the code, no file, the UI still answers, the project is as it was
  await expect(page.getByTestId('export-error')).toHaveAttribute('data-code', 'FFMPEG_CRASHED', { timeout: 15_000 });
  expect(entriesOf(dir)).toEqual([]);
  expect(await powerBlocks(launched)).toBe(0);
  await expect.poll(() => tmpEntries(launched)).toEqual([]);
  expect(JSON.stringify(await getProject(page))).toBe(before);
  await expect(page.getByTestId('export-start')).toBeEnabled();
  // Act: export again to a new name
  await startExport(launched, join(dir, 'again.mp4'));
  // Assert
  await expect(page.getByTestId('export-done')).toBeVisible({ timeout: 180_000 });
  expect(entriesOf(dir)).toEqual(['again.mp4']);
});

test('test_export_ffmpeg_failure_payload_has_reason_no_stderr_no_paths', { tag: '@media' }, async () => {
  // Arrange
  const { page } = launched;
  const dir = outputFolder();
  await recordJobEvents(page);
  await startExport(launched, join(dir, 'payload.mp4'));
  await waitForPercent(page, 5);
  // Act
  for (const pid of await ffmpegPids(launched)) process.kill(pid, 'SIGKILL');
  await expect(page.getByTestId('export-error')).toBeVisible({ timeout: 15_000 });
  // Assert: what the renderer got
  const failed = (await recordedEvents(page)).failed.filter((e) => e.kind === 'export');
  expect(failed).toHaveLength(1);
  const error = failed[0]?.error ?? {};
  expect(Object.keys(error).every((k) => ['code', 'message', 'retryable', 'details'].includes(k))).toBe(true);
  expect(Object.keys((error['details'] as Record<string, unknown> | undefined) ?? {})).toEqual(['reason']);
  expect(JSON.stringify(failed[0])).not.toMatch(/\/Users\/|\/private\/|\/var\/|ffmpeg version/);
  // Assert: what main logged: one job error record, tail <= 20 lines
  const logs = (await callMainHook(launched.app, 'appPaths')) as { logs: string };
  const lines = readFileSync(join(logs.logs, 'main.log'), 'utf8').split('\n').filter((l) => l.includes('ffmpeg was terminated by a signal') || l.includes('ffmpeg exited with a non-zero code'));
  expect(lines).toHaveLength(1);
  const meta = JSON.parse(lines[0]?.slice(lines[0].indexOf('{')) ?? '{}') as { stderrTail?: string | string[] };
  const tail = Array.isArray(meta.stderrTail) ? meta.stderrTail : String(meta.stderrTail ?? '').split('\n');
  expect(tail.length).toBeLessThanOrEqual(20);
  expect(existsSync(join(dir, 'payload.mp4'))).toBe(false);
});

test('test_export_quit_during_export_continue_keeps_app_and_job', { tag: '@media' }, async () => {
  // Arrange: the native question is answered "Tiếp tục xuất" (button 0) and counted
  const { page, app } = launched;
  const dir = outputFolder();
  await app.evaluate(({ dialog }) => {
    Object.assign(globalThis, { __betoQuitAsked: 0 });
    Object.assign(dialog, {
      showMessageBox: async () => {
        (globalThis as unknown as { __betoQuitAsked: number }).__betoQuitAsked += 1;
        return { response: 0 };
      },
    });
  });
  await startExport(launched, join(dir, 'quit.mp4'));
  await waitForPercent(page, 5);
  // Act: Cmd+Q
  await app.evaluate(({ app: electronApp }) => void electronApp.quit());
  await page.waitForTimeout(1500);
  // Assert: asked once, the window and the export are still there and still progressing
  expect(await app.evaluate(() => (globalThis as unknown as { __betoQuitAsked: number }).__betoQuitAsked)).toBe(1);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
  expect(await powerBlocks(launched)).toBe(1);
  const first = await ratioNow(page);
  await expect.poll(() => ratioNow(page), { timeout: 20_000 }).toBeGreaterThan(first);
  // Cleanup: cancel the export through the UI so the app can close
  await page.getByTestId('export-cancel').click();
  await expect(page.getByTestId('export-cancelled')).toBeVisible({ timeout: 5000 });
});


