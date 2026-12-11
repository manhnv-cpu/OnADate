// Review R1 (wiring without a failing test): a real quit (will-quit) must leave no ffmpeg child behind.
// jobs-ipc.ts installs it with installCancelOnQuit; deleting that line passed every other test.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO_ROOT, callMainHook, closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, loadCleanProject } from '../support/media-import';

// Why a shim and not the real ffmpeg: (1) a real ffmpeg whose parent died writes progress into a closed pipe and dies of
// SIGPIPE by itself; (2) Playwright kills the whole process group of the app when it exits. Either way an orphan dies and
// "the app cancelled it" cannot be told from "it was orphaned" (measured: deleting installCancelOnQuit still passed). The shim
// leaves the group (setsid), ignores SIGPIPE and only exits on SIGTERM, which only cancelAll() sends. ffprobe stays the real one.
function makeShimDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'beto-e2e-shim-'));
  const realProbe = resolve(REPO_ROOT, 'vendor/ffmpeg/bin/ffprobe');
  writeFileSync(join(dir, 'ffprobe'), `#!/bin/sh\nexec "${realProbe}" "$@"\n`);
  const shim = ['#!/usr/bin/perl', 'use POSIX;', 'POSIX::setsid();', "$SIG{PIPE} = 'IGNORE';", '$SIG{TERM} = sub { exit 143 };', '$| = 1;', 'while (1) { print "out_time_us=1000\\nprogress=continue\\n"; select(undef, undef, undef, 0.2); }', ''].join('\n');
  writeFileSync(join(dir, 'ffmpeg'), shim);
  for (const n of ['ffmpeg', 'ffprobe']) chmodSync(join(dir, n), 0o755);
  return dir;
}

const isShimFfmpeg = (pid: number): boolean => {
  try {
    return /beto-e2e-shim-[^ ]*\/ffmpeg/.test(execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }));
  } catch {
    return false; // already gone
  }
};

let launched: LaunchedApp;
let shimDir: string;
let pids: number[] = [];
test.beforeEach(async () => {
  shimDir = makeShimDir();
  launched = await launchApp({ env: { BETO_FFMPEG_DIR: shimDir } });
  await loadBlankProject(launched, 'quit kills children');
});
test.afterEach(async () => {
  for (const pid of pids) if (isAlive(pid)) process.kill(pid, 'SIGKILL'); // a failing run must not leave the shim looping
  await closeApp(launched).catch(() => undefined); // the app is already gone after the test body
  rmSync(shimDir, { recursive: true, force: true });
});

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
};

test('test_jobs_real_quit_leaves_no_ffmpeg_child_process_alive', { tag: '@media' }, async () => {
  // Arrange: a proxy job is running (the shim never finishes it); the project is clean so the close guard lets the quit through
  const page = launched.page;
  await importFixtures(launched, ['coded-2160p30-hevc-vfr-60s.mp4']);
  // jobPids also lists the ffprobe of the import; only the ffmpeg shim is a job
  const jobShims = async (): Promise<number[]> => ((await callMainHook(launched.app, 'jobPids')) as number[]).filter(isShimFfmpeg);
  await expect.poll(async () => (await jobShims()).length, { timeout: 30_000 }).toBe(1);
  pids = await jobShims();
  await loadCleanProject(page);
  expect(pids.filter(isAlive)).toEqual(pids); // precondition: the shim is really running when the quit starts
  const closed = new Promise<void>((resolve) => launched.app.once('close', () => resolve()));
  // Act
  await launched.app.evaluate(({ app }) => void app.quit()).catch(() => undefined); // the connection may drop while the app exits
  await closed;
  // Assert: cancelAll() sent SIGTERM (the shim does not die of anything else); the 2 s SIGKILL escalation is moot
  await expect.poll(() => pids.filter(isAlive), { timeout: 10_000 }).toEqual([]);
});
