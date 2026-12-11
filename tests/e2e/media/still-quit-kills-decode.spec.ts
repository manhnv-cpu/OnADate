// Phase 09a review M6 (wiring without a failing test): a real quit (will-quit) must kill a still frame decode that is running.
// media-ipc.ts installs it with installCancelOnQuit(app, stills, log); deleting that line passed every other test, because
// quit-kills-children.spec.ts only covers the job runner.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { frameToUs } from '../../../src/shared/time';
import type { ProjectV1 } from '../../../src/shared/project/project-types';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { REPO_ROOT, closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { capture, hook, openProject, previewDebug } from '../preview/preview-helpers';
import { importFixtures, loadBlankProject, loadCleanProject } from '../support/media-import';

// Why a shim, as in quit-kills-children.spec.ts: a real ffmpeg whose parent died ends by itself (SIGPIPE) and Playwright kills the app's
// process group, so "the app killed it" cannot be told from "it was orphaned". The shim leaves the group (setsid), ignores SIGPIPE and
// only exits on SIGTERM, which only cancelAll() sends. ffprobe stays the real one (the import needs it). A still decode is told from a
// proxy job by its argv: only the still asks for `-f rawvideo`.
const SHIM_PREFIX = 'beto-e2e-still-shim-';
function makeShimDir(): string {
  const dir = mkdtempSync(join(tmpdir(), SHIM_PREFIX));
  const realProbe = resolve(REPO_ROOT, 'vendor/ffmpeg/bin/ffprobe');
  writeFileSync(join(dir, 'ffprobe'), `#!/bin/sh\nexec "${realProbe}" "$@"\n`);
  const shim = ['#!/usr/bin/perl', 'use POSIX;', 'POSIX::setsid();', "$SIG{PIPE} = 'IGNORE';", '$SIG{TERM} = sub { exit 143 };', '$| = 1;', 'while (1) { print "out_time_us=1000\\nprogress=continue\\n"; select(undef, undef, undef, 0.2); }', ''].join('\n');
  writeFileSync(join(dir, 'ffmpeg'), shim);
  for (const n of ['ffmpeg', 'ffprobe']) chmodSync(join(dir, n), 0o755);
  return dir;
}

/** Pids of the shim processes of THIS test that are a still decode. */
const stillShimPids = (dir: string): number[] =>
  execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    .split('\n')
    .filter((line) => line.includes(`${dir}/ffmpeg`) && line.includes('rawvideo'))
    .map((line) => Number(line.trim().split(/\s+/)[0]));

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
};

let launched: LaunchedApp;
let shimDir: string;
let pids: number[] = [];
test.beforeEach(async () => {
  shimDir = makeShimDir();
  launched = await launchApp({ env: { BETO_FFMPEG_DIR: shimDir } });
  await loadBlankProject(launched, 'still quit kills decode');
});
test.afterEach(async () => {
  for (const pid of pids) if (isAlive(pid)) process.kill(pid, 'SIGKILL'); // a failing run must not leave the shim looping
  await closeApp(launched).catch(() => undefined); // the app is already gone after the test body
  rmSync(shimDir, { recursive: true, force: true });
});

test('test_stillFrame_real_quit_kills_a_still_decode_that_is_running', { tag: '@media' }, async () => {
  // Arrange: a clip of an imported file, and a capture whose still decode the shim never finishes
  const page = launched.page;
  await importFixtures(launched, ['coded-1080p30-h264-10s.mp4']);
  await expect.poll(async () => (await hook<{ project: ProjectV1 }>(page, 'getProjectState')).project.assets.length, { timeout: 30_000 }).toBe(1);
  const asset = (await hook<{ project: ProjectV1 }>(page, 'getProjectState')).project.assets[0];
  if (!asset) throw new Error('asset not imported');
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const project = makeProject({ name: 'still quit', assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 5_000_000, audioEnabled: false })] });
  await openProject(page, project);
  await expect.poll(async () => (await previewDebug(page)).projectId, { timeout: 10_000, intervals: [100] }).toBe(project.id);
  void capture(page, frameToUs(10, 30)).catch(() => undefined); // never answers; the app goes away under it
  await expect.poll(() => stillShimPids(shimDir).length, { timeout: 30_000, intervals: [100] }).toBe(1);
  pids = stillShimPids(shimDir);
  await loadCleanProject(page); // importing made the project dirty and the close guard would wait for a click
  expect(pids.filter(isAlive)).toEqual(pids); // precondition: the decode is really running when the quit starts
  const closed = new Promise<void>((resolveClosed) => launched.app.once('close', () => resolveClosed()));
  // Act
  await launched.app.evaluate(({ app }) => void app.quit()).catch(() => undefined); // the connection may drop while the app exits
  await closed;
  // Assert: will-quit -> cancelAll() sent SIGTERM (the shim dies of nothing else)
  await expect.poll(() => pids.filter(isAlive), { timeout: 10_000 }).toEqual([]);
});
