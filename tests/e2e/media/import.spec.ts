// Media bin in the real app: import shows the asset within 2 s with a progress bar (AC-008), a bad file does not stop the
// others (AC-009), derived files are readable through beto-media:// from the renderer origin (CORS, Range).
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeProject } from '../../support/project-builder';
import { REPO_ROOT, callMainHook, closeApp, launchApp, stubDialog } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

const fixture = (name: string): string => resolve(REPO_ROOT, 'tests/fixtures/media/generated', name);
let launched: LaunchedApp;

test.beforeEach(async () => {
  launched = await launchApp();
  const project = makeProject({ name: 'media e2e' });
  await launched.page.waitForFunction(() => typeof window.__betoTest?.loadProject === 'function');
  await launched.page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), project);
});
test.afterEach(async () => {
  // Importing makes the project dirty and P03's close guard would wait for a click: reload a clean project first.
  await launched.page.evaluate((p) => window.__betoTest?.loadProject?.(p, null), makeProject()).catch(() => undefined);
  await closeApp(launched);
});

const importClick = async (paths: string[]): Promise<void> => {
  await stubDialog(launched.app, 'showOpenDialog', { canceled: false, filePaths: paths });
  await launched.page.getByTestId('media-bin-import').click();
};
const derivedFor = (page: Page) =>
  page.evaluate(async () => {
    const state = window.__betoTest?.getProjectState?.() as { project: { assets: { id: string; fingerprint: { sizeBytes: number; headTailSha256: string } }[] } };
    const asset = state.project.assets[0];
    if (!asset) return null;
    const bytes = new TextEncoder().encode(`${asset.fingerprint.sizeBytes}:${asset.fingerprint.headTailSha256}`);
    const key = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
    return window.api.invoke('media:getDerived', { assetId: asset.id, fingerprintKey: key });
  });

test('test_mediaBin_import_shows_asset_le_2s_with_progress', { tag: '@media' }, async () => {
  // Arrange: the 4K HEVC VFR clip, whose proxy takes several seconds
  const page = launched.page;
  // Act
  const clickedAt = Date.now();
  await importClick([fixture('coded-2160p30-hevc-vfr-60s.mp4')]);
  await expect(page.getByTestId('media-asset')).toHaveCount(1, { timeout: 2000 });
  const toBin = Date.now() - clickedAt;
  // Assert: asset row with name, duration and badges; a progress bar that moves; a cancel button
  const row = page.getByTestId('media-asset');
  await expect(row).toContainText('coded-2160p30-hevc-vfr-60s.mp4');
  await expect(row).toContainText('4K');
  await expect(row).toContainText('VFR');
  await expect(row).toContainText('0:59');
  const bar = row.getByRole('progressbar');
  await expect(bar).toBeVisible();
  await expect(row.getByRole('button', { name: /Huỷ|Cancel/ })).toBeVisible();
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow').catch(() => '0')), { timeout: 30_000 }).toBeGreaterThan(0);
  // Assert: all three jobs finish, the bar goes away, the cache holds the files
  await expect(row.getByRole('progressbar')).toHaveCount(0, { timeout: 60_000 });
  // thumbnails and waveform are queued by the proxy job, so the bar can vanish for a moment before they start: wait for the runner
  await expect.poll(async () => ((await page.evaluate(() => window.api.invoke('job:list', {}))) as { ok: boolean; data: { jobs: unknown[] } }).data.jobs.length, { timeout: 30_000 }).toBe(0);
  const derived = await derivedFor(page);
  expect(derived?.ok && derived.data.proxyPath).toBeTruthy();
  expect(derived?.ok && derived.data.thumbsSpritePath).toBeTruthy();
  expect(toBin).toBeLessThan(2000);
  expect(await callMainHook(launched.app, 'cacheUsage')).toMatchObject({ bytes: expect.any(Number) });
});

test('test_mediaBin_import_corrupt_file_shows_error_app_responsive', { tag: '@media' }, async () => {
  // Arrange: a damaged file and a good one in the same import
  const page = launched.page;
  // Act
  await importClick([fixture('corrupt-truncated.mp4'), fixture('coded-1080p30-h264-10s.mp4')]);
  // Assert: the good file is in the bin, the bad one is reported by name, and the app still answers
  await expect(page.getByTestId('media-asset')).toHaveCount(1);
  await expect(page.getByTestId('media-asset')).toContainText('coded-1080p30-h264-10s.mp4');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('corrupt-truncated.mp4');
  await expect(alert).not.toContainText('moov');
  await expect(alert).not.toContainText('/Users/');
  expect(await page.evaluate(() => 1 + 1)).toBe(2);
  await alert.getByRole('button', { name: /Đóng|Dismiss/ }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('test_mediaBin_cancel_button_stops_the_job_and_shows_no_error', { tag: '@media' }, async () => {
  // Arrange
  const page = launched.page;
  await importClick([fixture('coded-2160p30-hevc-vfr-60s.mp4')]);
  const row = page.getByTestId('media-asset');
  await expect(row.getByRole('progressbar')).toBeVisible();
  // Act
  await row.getByRole('button', { name: /Huỷ|Cancel/ }).click();
  // Assert: no failure notice for a cancel, and the job is gone from the runner within a few seconds
  await expect.poll(async () => {
    const r = await page.evaluate(() => window.api.invoke('job:list', {}));
    return r.ok ? r.data.jobs.filter((j) => j.kind === 'proxy').length : -1;
  }, { timeout: 8000 }).toBe(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('test_mediaProtocol_derived_file_plays_in_video_crossorigin_and_foreign_paths_are_404', { tag: '@media' }, async () => {
  // Arrange: import the 10 s clip and wait for the proxy
  const page = launched.page;
  await importClick([fixture('coded-1080p30-h264-10s.mp4')]);
  await expect(page.getByTestId('media-asset')).toHaveCount(1);
  await expect.poll(async () => (await derivedFor(page))?.ok === true, { timeout: 30_000 }).toBe(true);
  const derived = await derivedFor(page);
  const proxyPath = derived?.ok ? derived.data.proxyPath : undefined;
  expect(proxyPath).toBeTruthy();
  // Act + Assert: a <video crossorigin="anonymous"> reads metadata from beto-media:// (CORS + Range work end to end)
  const duration = await page.evaluate(
    (path) =>
      new Promise<number>((resolveDuration, reject) => {
        const url = `beto-media://local${path?.split('/').map(encodeURIComponent).join('/')}`;
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.onloadedmetadata = () => resolveDuration(video.duration);
        video.onerror = () => reject(new Error('video error'));
        video.src = url;
      }),
    proxyPath,
  );
  expect(duration).toBeGreaterThan(9);
  // Assert: a readable file the user never granted, and a path outside everything, are 404 (not 200, not a leak)
  const statuses = await page.evaluate(async () => {
    const get = async (p: string) => (await fetch(`beto-media://local${p}`)).status;
    return [await get('/etc/hosts'), await get('/etc/passwd')];
  });
  expect(statuses).toEqual([404, 404]);
});
