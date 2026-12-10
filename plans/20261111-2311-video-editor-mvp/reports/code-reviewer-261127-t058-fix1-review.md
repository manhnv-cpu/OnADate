# Code review: T-058 fix round 1 (re-review)

## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (pack scanner on `tests/golden/*`: 0 findings)
- Typecheck: pass (`npm run typecheck`, rc 0, run by me)
- Lint: pass (`npm run lint`, rc 0, 0 errors, run by me)
- Build: not run (an Electron build writes `out/`, which the tester holds under the lock)
- Tests: 1238/1238 unit (`npm run test:unit`, 148 files, rc 0, run by me). Golden, integration and e2e: not run by me (the caller reserved them for the tester); the dev's `fix1-*.txt` logs were read, not re-run.
- Handoffs: none
- Plan tasks: 8/8 steps present in the files, missing: none (unchanged from round 0; `project-manager` owns the checkboxes)

## Scope
- Files reviewed in full: `tests/golden/{golden-frames,golden-harness,golden-codes}.ts`, `tests/golden/{harness-self-check,baseline-cuts}.spec.ts`, `tests/unit/golden/golden-frames.test.ts`, `tests/integration/golden/golden-frames.test.ts`, `tests/e2e/integration/{thumbnails-waveform.spec.ts,import-place-export.spec.ts,integration-helpers.ts}`. All under 200 lines (largest `golden-harness.ts`, 144).
- Also read: `src/main/ffmpeg/spawn-ffmpeg.ts` (`livePids`), `src/main/jobs/jobs-ipc.ts` (`jobPids` hook), `src/renderer/state/derived-store.ts`, `tests/e2e/project/project-helpers.ts` (`disposeApp`), `tests/e2e/support/launch-app.ts` (`callMainHook`), the dev's mutation logs in `scratchpad/p09/mutlogs/fix1-*.txt`.
- Base..Head: no git repo and no range given; files reviewed directly. No git run.
- I also ran the pack type-safety scan: 3 low `as` casts, all pre-existing shapes (JSON.parse typed `Probed`, canvas element, `callMainHook` result). Not findings.

## Closure table

| Finding | Status | Evidence |
|---|---|---|
| M1 decode check blind | closed | `import-place-export.spec.ts:59-61`: `spawnSync(ffmpeg, ['-v','error','-nostdin','-i',file,'-f','null','-'], {encoding:'utf8'})`, then `status` is 0 and `stderr.trim()` is `''`. No `-t`/`-frames`, so the whole stream is decoded. A spawn error or a signal gives `status` null, which fails the first assert. Negative control `mutlogs/fix1-m1-byte-flipped-export.txt`: line 64 (`status`) passes, line 65 (`stderr`) fails with `Invalid NAL unit size`, `ESC overflow`. That shows status is 0 on a corrupt file, so the stderr assert is what catches it. |
| M2 baseline SSIM-only | closed | `baseline-cuts.spec.ts:32-37` `expectedCode`; I re-derived it: V2 B@20 s covers frames 60-149, V1 A@0 frames 0-119, A@6 s frames 120-239 (code 180+k-120), B@10 s frames 240-359 (300+k-240). `:40-48` compares both preview and export code, asserted at `:60` and `:75`, both cases `keepArtifacts: true` (`:54`, `:70`). Not vacuous: `:59` / `:74` assert the sample times equal a non-empty list (20 / 8) before the code check; `golden-codes.ts:12` throws on `artifactsDir === null`; `golden-harness.ts:110` `expect(times.length).toBeGreaterThan(0)`. Control `fix1-m2-preview-1-frame-late.txt`: fails on the code assert (`frame 1: preview 2 export 1 want 1`). Self-check reuses the reader (`harness-self-check.spec.ts:38`) and has `toHaveLength(20)` at `:33`. |
| M3 spread not pinned | closed | `golden-frames.test.ts:39` exact list `[1,20,39,57,76,95,114,133,151,170,189,208,226,245,264,283,302,320,339,358]`. I recomputed `1 + round(i*357/19)` for all 20 i: matches. Also: gap spread <= 1 (`:46`), `count===1` gives frame 179 (`:53`), `count===available` 28 gives frames 1..28 (`:61`), 29 throws (`:67`). Unit run 1238/1238. Control `fix1-m3-consecutive-1-to-20.txt` red on the exact-list test. |
| Tester Q3 explicit times | closed | `baseline-cuts.spec.ts:74` `expect(result.ssims.map(s => s.tUs)).toEqual(sampleTimesUs)`; `:59` same for the 20-frame case. The code check at `:75` also proves the content at those frames. Control `fix1-q3-explicit-times-ignored.txt`: Expected 8, Received 20. |
| L1 workDir leak | closed | `golden-harness.ts:99-103`: `workDir` created, then `launchApp()` is the first statement inside `try`; `finally` (`:140-142`) always removes `workDir`. No test of the launch-failure path (by reading only), acceptable. |
| L2 / Q2 orphan ffmpeg | closed | `golden-harness.ts:74-95`. Only pids from `jobPids` (`jobs-ipc.ts:19` -> `livePids()` of `spawn-ffmpeg.ts:19`, i.e. children this app spawned) are killed, one by one with `process.kill(pid, 'SIGKILL')`; no `pkill`. Order: pids read first, close or `disposeApp`, then kill; `finally` removes `workDir` after `shutDown` (`:141-142`). Control `fix1-l2-forced-export-timeout-after-fix.txt`: fails in 4.0 s with `export did not finish within 1000 ms`, `golden: killing ffmpeg still running at shutdown: 76108`. Residual items are N1 and N2 below (Low). |
| L3 silent catch | closed | `golden-harness.ts:82-84` logs `graceful close failed`; `:137-139` rethrows the original error; `disposeApp` (`project-helpers.ts:48-57`) swallows its own errors, so it cannot replace the test error. |
| L4 Maps / dead fallbacks | closed | `golden-harness.ts:111` one `samples` array; `?? ''` and `if (!from) continue` gone. Remaining `ssims[i]?.ssim ?? 0` (`:124`) is a safe direction: a missing value counts as below threshold and keeps artifacts. |
| L5 fixed sleep | closed, with a residual (N3) | `thumbnails-waveform.spec.ts:75-78`: `.media-bin-job` count 0, then `expect.poll(jobPids).toEqual([])`, then the counter delta. `getDerived` is read-only (`derived-store.ts:62`) and the clip pictures only appear after it returns, so a regeneration would have run (and been counted) before `expectThumbnailsAndWaveform` returns. The wait can still pass instantly (see N3). The dev did not re-run the fresh-cache mutation against the new wait. |
| L6 fail-fast | closed | `integration-helpers.ts:22-32` checks `export-error` first (reports `data-code`), then `export-done`; used at `import-place-export.spec.ts:50` and `golden-harness.ts:58`. Control `fix1-l6-export-fails-fast.txt`: fails in 2.1 s with `VALIDATION_ERROR`. |
| L9 tmp prefix | closed | `tests/integration/golden/golden-frames.test.ts:16` is now `beto-frames-it-`; the self-check filter (`harness-self-check.spec.ts:13`) matches only `beto-golden-`. `ls /private/tmp` shows no `beto-golden-*`/`beto-frames-*` dirs and `pgrep -fl vendor/ffmpeg` is empty at review time. |

L7, L8, L10, L11, L12 are deferred to T-059 as agreed; no fix made them worse.

## Critical
None.

## High
None.

## Medium
None.

## Low (new, none blocks merge)

- **N1. `jobPids` read has no timeout and no shape check.** `golden-harness.ts:76`
  ```ts
  const pids = await (callMainHook(launched.app, 'jobPids') as Promise<number[]>).catch(() => [] as number[]);
  ```
  - A wedged main process makes `app.evaluate` hang, so a failed case would stall until the Playwright test timeout (the same symptom the fix removed). `callMainHook` also resolves `undefined` when the hook is missing; `.catch` does not cover that, and `pids.length` on `:87` would then throw in `finally` and mask the original error. The hook exists in test builds (`jobs-ipc.ts:19`), so this only bites on a wedged app.
  - Fix: wrap in the existing `withTimeout(..., 5_000, 'reading jobPids')` and `?? []`.
- **N2. Stale-pid window.** `golden-harness.ts:76` vs `:88-94`. Pids are read before `loadCleanProject` + up to 20 s of graceful close, and killed after. A listed ffmpeg that exits in that window could have its pid reused before `process.kill`. Probability is very low and only on the failed-close path. Optional: re-read `jobPids` right before the kill, when the main process is still alive.
- **N3. L5 wait can pass at once.** `thumbnails-waveform.spec.ts:76-77`: `toHaveCount(0)` and an empty `jobPids` are both true on the first read when nothing runs, so a derived job queued after the pictures are drawn is not waited for. The old 1.5 s sleep covered that window; the new wait covers only jobs already started. In this code path I found no trigger that spawns after `getDerived` answers, so I rate it residual. Optional hardening: assert the bin shows the asset after reopen (`media-asset` count 1) before the idle wait.

## Tech debt
- Same as round 0: artifacts under `test-results/golden/` (Playwright `outputDir`, wiped at the start of each run); no test for the launch-failure path of L1.

## Declined to judge
- none new. (Round 0 items AC-010 per asset kind, R5 residual spawn window, and the 1-run timing evidence stand as before.)

## Positive observations
- The M1 control shows `status` 0 with a corrupt file, which is why the stderr assert matters; both are kept.
- M2 closes the T1 shape: codes are compared exactly on the cut boundaries, so P10/P12 inherit a frame-alignment oracle that SSIM cannot give.
- The L2 fix found a real hang (`closeApp` blocked by the "export is running" guard), not just an orphan, and it has a before/after log.

## Recommended actions
1. Merge-ready for T-058 as is. Optionally take N1 (timeout plus `?? []`) with T-059, since it touches the same `shutDown`.
2. N2 and N3 as optional hardening in T-059.
3. Tester: re-run golden x2, integration and e2e once more on the final files; the dev's logs show rc 0 but I did not re-run them.

## Questions for the user
1. Take N1/N3 now, or leave them in T-059 with L7, L8, L10, L11, L12?
   - Khuyến nghị: leave in T-059; none changes a verdict today and all are test-support code.
   - Hệ quả nếu chọn sai: a wedged app can stall a failed golden run until the test timeout (N1); a late derived job after reopen could be missed (N3).
   - Độ tin cậy: trung bình (N1 read from code, not forced; N3 based on `derived-store.ts` having no spawn trigger, I did not trace main-side scheduling).
