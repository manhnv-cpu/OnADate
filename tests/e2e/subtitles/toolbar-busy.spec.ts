// T-060 10b item 5 (owner Q2): a toolbar button looks busy (disabled + aria-busy) while its own flow runs, and only then.
//   Nhập SRT / Xuất SRT: busy for the whole subtitle import/export (the flow drops a second click anyway).
//   Xuất video: busy only during the short start step; while the export runs it stays clickable to reopen the progress dialog.
// The slow step is held in main (a dialog or the export:start handler that waits for a flag), so the busy window is deterministic.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { closeApp, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose } from '../timeline/timeline-helpers';
import { openTextProject, textProject, tmpFolder } from './subtitle-helpers';

declare global {
  // flags read by the held main-process steps below (set by release())
  var __betoHeld: Record<string, boolean> | undefined;
}

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openTextProject(launched.page, textProject().project);
});
// A normal quit, not a kill: these apps ran a held, faked export, and killing such an app was followed by a hang of a later spec's
// raster drawing (rounds 3 and 5 of T-060 10b, cause not proven). The project is clean (nothing edited), so no close guard waits.
// If the quit does not finish in 10 s, fall back to the kill.
test.afterEach(async () => {
  const quit = launched.app.close().then(() => true, () => false);
  const closed = await Promise.race([quit, new Promise<boolean>((r) => setTimeout(() => r(false), 10_000))]);
  if (closed) await closeApp(launched);
  else await dispose(launched);
});

const button = (name: string): Locator => launched.page.getByRole('toolbar').getByRole('button', { name, exact: true });
const release = (flag: string): Promise<void> =>
  launched.app.evaluate((_electron, f) => {
    globalThis.__betoHeld = { ...globalThis.__betoHeld, [f]: true };
  }, flag);

// Busy = aria-disabled (still focusable, N1) + aria-busy + dimmed; Playwright's toBeDisabled counts aria-disabled.
async function expectBusy(name: string): Promise<void> {
  await expect(button(name)).toBeDisabled();
  await expect(button(name)).toHaveAttribute('aria-disabled', 'true');
  await expect(button(name)).toHaveAttribute('aria-busy', 'true');
  await expect(button(name)).toHaveCSS('opacity', '0.45');
}
async function expectIdle(name: string): Promise<void> {
  await expect(button(name)).toBeEnabled();
  await expect(button(name)).not.toHaveAttribute('aria-disabled', /.*/);
  await expect(button(name)).not.toHaveAttribute('aria-busy', /.*/);
}

/** The open dialog of "Nhập SRT" waits until release('open'), then answers "cancelled". */
const holdOpenDialog = (): Promise<void> =>
  launched.app.evaluate(({ dialog }) => {
    Object.assign(dialog, {
      showOpenDialog: async () => {
        globalThis.__betoDialogCalls = { ...globalThis.__betoDialogCalls, open: [...(globalThis.__betoDialogCalls?.['open'] ?? []), 'held'] };
        while (globalThis.__betoHeld?.['open'] !== true) await new Promise((r) => setTimeout(r, 20));
        return { canceled: true, filePaths: [] };
      },
    });
  });
/** export:start waits until release('start'), then answers with a job that never reports (an export "running"); the save panel answers a path. */
async function holdExportStart(): Promise<void> {
  await launched.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('export:start');
    ipcMain.handle('export:start', async () => {
      globalThis.__betoDialogCalls = { ...globalThis.__betoDialogCalls, start: [...(globalThis.__betoDialogCalls?.['start'] ?? []), 'held'] };
      while (globalThis.__betoHeld?.['start'] !== true) await new Promise((r) => setTimeout(r, 20));
      return { ok: true, data: { jobId: 'e2e-held-job' } };
    });
  });
  await stubDialog(launched.app, 'showSaveDialog', { canceled: false, filePath: join(tmpFolder(), 'held.mp4') });
}
/** Ends the held job the way main reports a cancel, so the app is never killed mid-"export". Releases the start first if a test failed
 * before doing it (a job event that arrives while the start is pending is kept and replayed by the flow). */
async function endHeldExport(): Promise<void> {
  await release('start');
  await launched.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('job:failed', { jobId: 'e2e-held-job', kind: 'export', error: { code: 'JOB_CANCELLED', message: 'cancelled', retryable: false } }),
  );
  await expect(launched.page.getByTestId('export-cancelled')).toBeVisible();
}

test('test_toolbar_srt_import_running_disables_subtitle_buttons_then_reenables_them', async () => {
  // Arrange: the open dialog of "Nhập SRT" is held
  await holdOpenDialog();
  // Act
  await button('Nhập SRT').click();
  // Assert: both subtitle buttons look busy; the other toolbar buttons are untouched
  await expectBusy('Nhập SRT');
  await expectBusy('Xuất SRT');
  await expectIdle('Xuất video');
  await expectIdle('Thêm chữ');
  // Act: the import ends
  await release('open');
  // Assert
  await expectIdle('Nhập SRT');
  await expectIdle('Xuất SRT');
});

test('test_toolbar_export_busy_only_while_starting_then_reopens_progress_with_cancel', async () => {
  // Arrange: export:start is held
  const { page } = launched;
  await holdExportStart();
  await button('Xuất video').click();
  // Act: "Xuất" in the dialog; export:start is pending
  await page.getByTestId('export-start').click();
  // Assert: the export button is busy during the start step only; subtitle buttons are untouched
  await expectBusy('Xuất video');
  await expectIdle('Nhập SRT');
  // Act: main answers, the export runs; the user closes the dialog
  await release('start');
  await expect(page.getByTestId('export-cancel')).toBeEnabled();
  await page.getByTestId('export-close').click();
  // Assert: while running the button is clickable and brings back the progress dialog with Cancel
  await expectIdle('Xuất video');
  await button('Xuất video').click();
  await expect(page.getByTestId('export-dialog')).toBeVisible();
  await expect(page.getByTestId('export-cancel')).toBeEnabled();
  // Cleanup
  await endHeldExport();
  await expectIdle('Xuất video');
});

// UI review N1: a keyboard user keeps their place. The button pressed with Enter still has focus when its operation is over.
test('test_toolbar_srt_import_by_keyboard_keeps_focus_on_the_button_after_it_finishes', async () => {
  // Arrange
  await holdOpenDialog();
  await button('Nhập SRT').focus();
  // Act: Enter starts the import; it is busy while the dialog is held, then the dialog closes
  await launched.page.keyboard.press('Enter');
  await expectBusy('Nhập SRT');
  await launched.page.keyboard.press('Enter'); // a second press while busy does nothing
  const opened = await launched.app.evaluate(() => globalThis.__betoDialogCalls?.['open']?.length ?? 0);
  await release('open');
  await expect(button('Nhập SRT')).not.toHaveAttribute('aria-busy', /.*/);
  // Assert: one dialog only, and the focus is where the user left it
  expect(opened).toBe(1);
  await expect(button('Nhập SRT')).toBeFocused();
});

test('test_export_start_by_keyboard_keeps_focus_on_the_start_button_after_the_start_step', async () => {
  // Arrange: the dialog is open with focus on "Xuất" (autofocus); export:start is held
  const { page } = launched;
  await holdExportStart();
  await button('Xuất video').click();
  const start = page.getByTestId('export-start');
  await expect(start).toBeFocused();
  const starts = (): Promise<number> => launched.app.evaluate(() => globalThis.__betoDialogCalls?.['start']?.length ?? 0);
  try {
    // Act: Enter starts the export; a second Enter while it starts, and a third while it runs
    await page.keyboard.press('Enter');
    await expect(start).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Enter');
    await release('start');
    await expect(page.getByTestId('export-cancel')).toBeEnabled();
    await page.keyboard.press('Enter');
    // Assert: one export:start only, and the focus is still on the button the user pressed
    expect(await starts()).toBe(1);
    await expect(start).toBeFocused();
    await expect(start).toHaveAttribute('aria-disabled', 'true');
  } finally {
    await endHeldExport(); // never leave the app killed mid-"export"
  }
});
