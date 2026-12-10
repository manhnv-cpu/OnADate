// Shared by the cross-phase specs in this folder (and the golden harness): replay a media-bin drag onto a timeline lane, wait for an export to end.
import type { Page } from '@playwright/test';
import { ASSET_DRAG_MIME } from '../../../src/shared/dnd-mime';

/** Replays the bin's dragstart payload as dragover + drop on the lane of `trackId`, `offsetPx` from the lane's left edge (= timeline time 0, zoom 50 px/s). */
export async function dropAssetOnTrack(page: Page, assetId: string, trackId: string, offsetPx = 0): Promise<void> {
  const lane = page.locator(`[data-testid="track-lane"][data-track-id="${trackId}"]`);
  const box = await lane.boundingBox();
  if (!box) throw new Error('track lane is not visible');
  await page.evaluate(
    ({ mime, id, track, x, y }) => {
      const el = document.querySelector(`[data-testid="track-lane"][data-track-id="${track}"]`);
      const dataTransfer = new DataTransfer();
      dataTransfer.setData(mime, id);
      for (const type of ['dragover', 'drop']) el?.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: x, clientY: y }));
    },
    { mime: ASSET_DRAG_MIME, id: assetId, track: trackId, x: box.x + offsetPx, y: box.y + box.height / 2 },
  );
}

/** Waits for the export dialog to show "done"; fails at once, with the error code, when it shows "error" (no waiting out the timeout). */
export async function waitForExportOutcome(page: Page, timeoutMs: number): Promise<void> {
  const done = page.getByTestId('export-done');
  const failed = page.getByTestId('export-error');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await failed.count()) throw new Error(`export failed: ${(await failed.getAttribute('data-code')) ?? 'unknown code'}`);
    if (await done.count()) return;
    await page.waitForTimeout(250);
  }
  throw new Error(`export did not finish within ${timeoutMs} ms`);
}
