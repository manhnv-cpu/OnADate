# Code review: T-058 phase 09 golden SSIM harness + cross-phase e2e

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (2 scanner hits on `md5` in `tests/integration/golden/golden-frames.test.ts:33` are false positives: md5 only compares two PNGs, it is not a security use)
- Typecheck: pass (`npm run typecheck`, rc 0: tsconfig.node.json and tsconfig.web.json)
- Lint: pass (`npm run lint`, rc 0, 0 errors)
- Build: not run (an Electron build writes `out/`, which the tester holds under the lock)
- Tests: not run (the caller restricted this review to typecheck and lint; the tester is running e2e/golden under the lock). The dev report's numbers were not re-checked by me.
- Handoffs: none
- Plan tasks: 8/8 steps present in the files (step 0 gate and the step 8 runs rest on the dev report, not on my runs), missing: none. The plan's Todo checkboxes are unchecked; `project-manager` updates them.

## Scope
- Files reviewed in full: `tests/golden/golden-frames.ts` (70 lines), `tests/golden/golden-harness.ts` (122), `tests/golden/harness-self-check.spec.ts` (48), `tests/golden/baseline-cuts.spec.ts` (53), `tests/unit/golden/golden-frames.test.ts` (42), `tests/integration/golden/golden-frames.test.ts` (78), `tests/e2e/integration/thumbnails-waveform.spec.ts` (77), `tests/e2e/integration/import-place-export.spec.ts` (61), `tests/e2e/integration/integration-helpers.ts` (19), `tsconfig.node.json` (23).
- Also read for context: `playwright.config.ts`, `vitest.config.mts`, `tsconfig.web.json`, `launch-app.ts`, `media-import.ts`, `preview-helpers.ts`, `export-helpers.ts`, `project-helpers.ts` (disposeApp), `spawn-ffmpeg.ts`, `still-frame-service.ts`, `ClipWaveform.tsx`, `ClipThumbnails.tsx`, the plan and the dev report.
- Base..Head: no git repo, so no range. The files above were reviewed as new files.
- Experiments I ran (read-only, in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/rv/`): the vendored ffmpeg on a copy of the fixture, once to test the decode check (M1) and once to test the seek pre-roll (L8). No e2e/golden/perf run, `out/` not touched.

## Critical
None.

## High
None.

## Medium

### M1. The "plays to the end" assertion cannot fail on decode errors
`tests/e2e/integration/import-place-export.spec.ts:59-60`
```ts
const decoded = execFileSync(bin('ffmpeg'), ['-v', 'error', '-nostdin', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
expect(decoded).toBe('');
```
- ffmpeg writes `-v error` messages to stderr. `execFileSync` returns only stdout, and `-f null -` writes nothing to stdout, so `decoded` is `''` always. ffmpeg also exits 0 on corrupt packets, so `execFileSync` does not throw.
- Reproduced: I flipped 400 bytes in a copy of `coded-1080p30-h264-10s.mp4` and ran the same argv. ffmpeg printed `Invalid NAL unit size`, `missing picture in access unit` and `error in spectral data, ESC overflow` on stderr. The call still returned `""` and did not throw. The assertion would pass.
- Impact: the comment on line 58 claims a full decode reports no error. Only an unreadable container (non-zero exit) would be caught. A truncated or corrupt export with a valid moov passes. This is the shape in T2 (test stays green after the behaviour is broken).
- Fix: use `spawnSync` (or `execFile` with the stderr callback), assert `status === 0` and `stderr.trim() === ''`. Or add `-xerror` and assert the exit status. Run the negative control with the corrupted copy.

### M2. The baseline 20-frame case has a thin margin for a 1-frame offset, and no exact frame check
`tests/golden/baseline-cuts.spec.ts:39` (and `:52`)
```ts
expect(result.min, `per-frame SSIM ...`).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM);
```
- Per the dev report, a preview captured 1 frame late gives min 0.948247 in the 20-frame case, against a threshold of 0.95 and a clean min of 0.9916. A 1-frame offset is caught by about 0.002. The boundary case reaches 0.9405 with the same mutation, so a 1-frame shift is caught today. I did not re-run these numbers.
- The fixtures are coded (frame n paints code n), so an exact check exists: `harness-self-check.spec.ts:36-43` already decodes the codes. The baseline cases rely on SSIM only (T1: one assertion shape).
- Why it matters: P10 (text) and P12 (effects) will build on this harness with less clean content. For those, SSIM may tolerate a 1-frame shift. The baseline is the case that proves frame alignment on cuts and two tracks.
- Fix: run the baseline boundary case with `keepArtifacts: true`, decode both PNGs with `decodeCapturedCode`, and compare to the expected source frame (`usToFrame(sourceInUs + t - timelineStartUs)`). Do the same for the 4K VFR clip.

### M3. Unit test does not pin "spread evenly", count == 1, or count == available
`tests/unit/golden/golden-frames.test.ts:23-35`
- The assertions are: length 20, on-grid, increasing, unique, `frames[0] >= 1`, `frames[19] <= 358`. A mutation that returns frames 1..20 (consecutive) satisfies all of them, and the golden run would then sample only the first 0.7 s of a 12 s project. The doc comment on `golden-frames.ts:33-36` promises even spread.
- Not covered: `count === 1` (`golden-frames.ts:43`), `count === available` (28 for 1 s at 30 fps; only 29 is tested), and the first/last sample values (1 and 358).
- The dev's mutation table covers only `first = 0` and `last = frames - 1`, not the spread formula.
- Fix: assert `frames[0] === 1`, `frames[19] === 358`, the maximum gap minus the minimum gap <= 1 frame, `evenSampleTimesUs(1_000_000, 28, 30)` has length 28, and the `count === 1` case returns the middle frame.

## Low

- **L1. `workDir` leaks when `launchApp()` throws.** `tests/golden/golden-harness.ts:69-70`: `const workDir = realpathSync(mkdtempSync(...)); const launched = await launchApp();` and the `try` starts on line 71. A failed launch leaves `beto-golden-*` in tmp. Fix: move `launchApp()` inside the `try`, or create `workDir` after it.
- **L2. Cleanup order and possible orphan ffmpeg on failure paths.** `golden-harness.ts:113-120`: `rmSync(workDir)` runs first, then `loadCleanProject`, `closeApp`, and on error `disposeApp`. `disposeApp` is `SIGKILL` on the Electron main (`project-helpers.ts:51`). A SIGKILL gives the main process no chance to kill its ffmpeg children (`spawnFfmpeg` children are not detached, but they are not killed by the parent's death either). After the 150 s export timeout, or a hung export, an export ffmpeg may keep running and write into a directory that was already deleted. I did not run this, so it is unverified. Fix: close the app first, then delete the dir; on the `disposeApp` path read `jobPids` before the kill and `process.kill` any left over.
- **L3. Silent catch.** `golden-harness.ts:118` is `} catch {` with no log. The cause of a failed `closeApp` is lost. A throw from `disposeApp` would also replace the original test error. Fix: log the cause (`process.stderr.write`) and wrap `disposeApp` so the original error stays.
- **L4. Dead fallbacks.** `golden-harness.ts:93` `previews.get(tUs) ?? ''` and `:107` `if (!from) continue;`. Both hide a logic error (S1). Keep one array of `{ tUs, preview }` and drop the two `Map`s.
- **L5. Fixed sleep gives only false-green.** `thumbnails-waveform.spec.ts:75` `await launched.page.waitForTimeout(1500); // a late derived-file job would show up here`. A derived job that starts after 1.5 s is missed. It cannot make the test red by chance, so it is not flaky-red. The dev's mutation (fresh cache gives 7 spawns) shows the check can fail. Better: wait for `.media-bin-job` count 0 and for `jobPids` to be empty, then read the counter.
- **L6. No fail-fast on export error.** `import-place-export.spec.ts:50` waits 150 s for `export-done` and never looks at `export-error`, so a failed export gives only "not visible" after 150 s. `exportThroughDialog` (`golden-harness.ts:56-64`) already does it right; share it or copy its polling.
- **L7. Time constant inconsistency.** `import-place-export.spec.ts:15` `FRAME_US = 33_334` and `harness-self-check.spec.ts:44` `33_334` against `baseline-cuts.spec.ts:38` `frameToUs(1, 30)` (= 33_333). Use `frameToUs(1, 30)` everywhere. `baseline-cuts.spec.ts:35,49` `Math.round((s.tUs * 30) / S)` duplicates `usToFrame`; the `GOLDEN_JSON` line is repeated in 3 places.
- **L8. Seek pre-roll is not pinned by any test.** The unit/integration tests pass the same with `-ss tUs`. I ran the vendored ffmpeg on the fixture for k = 1, 2, 5, 8, 150, 152, 298 (the k that round up and down) with and without the 1 ms pre-roll: all 7 equal the by-index frame in both forms. The comment `golden-frames.ts:48-49` ("rounding of the pts could land one frame early") is therefore not reproducible on this fixture. The pre-roll is harmless; keep it, but the claim is untested.
- **L9. Leak check can see other tests' dirs.** `harness-self-check.spec.ts:13` filters tmp by `startsWith('beto-golden-')`. The integration test uses `beto-golden-it-` (`tests/integration/golden/golden-frames.test.ts:16`), which also matches. `npm run test:integration` in parallel with golden could make the leak assertion flaky. Fix: rename the integration prefix (for example `beto-frames-it-`).
- **L10. Untested edges (T5).** `ssimOf` with two different sizes (ffmpeg should fail; the policy is not stated by any test), and `extractFrame` at 60 fps. `Fps` allows 60 and P10/P12 may use it.
- **L11. Duplicate drop helper.** `integration-helpers.ts:6-19` repeats the replay pattern of `tests/e2e/timeline/edit.spec.ts:189-209`. That file is outside the OWNED list, so only worth a ticket.
- **L12. Names with `it.each`.** `tests/integration/golden/golden-frames.test.ts:25` uses `it.each([1,150,298])('..._k%i')`. T6 is about vitest 4.1.x; this repo pins vitest 5.1.0 (`package.json`), so it probably does not apply. The final names were not confirmed (not run). The tester should compare the three names with the baseline.

## Tech debt
- `golden-harness.ts` writes artifacts under `test-results/golden/<name>/`, which is Playwright's `outputDir` (`playwright.config.ts`, emptied at the start of each run). A failing pair must be read before the next run. A dir outside `outputDir` (for example `golden-artifacts/` in `.gitignore`) would keep evidence between runs.
- `tests/e2e/integration/thumbnails-waveform.spec.ts` has no `test.setTimeout`. The e2e project timeout is 60 s (`playwright.config.ts`) while the in-test waits add up to 30 + 60 + 30 + 30 s. It ran in 4.3 s (dev log), so only a slow machine would hit it.
- CI: the plan says the integration job is `if: false` and golden is not in CI (T3). These tests run only locally. Not a defect of this diff.

## Declined to judge
- AC-010 is met per asset kind (video on V1 shows thumbnails, audio on A1 shows a waveform), not "a video clip shows a waveform" (R2). The owner accepted it (dev report, Q1 closed); the timeline code supports it (`ClipWaveform` is only drawn on audio tracks). Whether AC-010 wants the embedded audio of a video clip drawn is a product call.
- R5 residual: a spawn between process start and the first `spawnCount` read is not seen. Accepted by the dev as cost-if-wrong; the baseline read happens right after `relaunch`.
- Whether 1 run per case on a shared M2 is enough timing evidence for NFR "<= 3 min". Not a code question.

## Positive observations
- ffmpeg/ffprobe are called with `execFile` and an argv array, no shell (`golden-frames.ts:17,55,60,66`); paths come from `mkdtemp` or the repo and the harness sanitizes `c.name`. No injection path.
- Failures are loud: `parseSsimAll` throws without `All:`, `exec` keeps the stderr tail and `cause`, and a failed `ssim` run is never read as a score. The off-grid time guard (`golden-frames.ts:53`) prevents a silent neighbour frame.
- `expect(times.length).toBeGreaterThan(0)` (`golden-harness.ts:78`) closes the empty-collection hole (T4), so `Math.min(...[])` cannot be reached.
- The self-check asserts code == timeline frame as well as preview == export (R4), so an equal-but-shifted pair cannot pass. The mutation table (parse regex, first/last frame, seek 3 frames late, workDir removal, threshold, capture 3 frames late, relaunch with fresh cache) is a real negative control for most assertions.
- Frame-time math is consistent: `frameToUs(k)` samples, `usToFrame(duration)` frame count, `last = frames - 2`, `trim=start_frame=k:end_frame=k+1` as by-index oracle, and `spawnCount - stillFrameCount` is correct because `still-frame-service.ts:114` goes through `runProcess` then `spawnFfmpeg`, so each still counts in both.
- `tsconfig.node.json` adds only `tests/unit/golden/**/*`. `tsconfig.web.json` includes only `tests/support/**` and `tests/unit/renderer/**`, so no Node types reach the renderer. Both typechecks pass. All 9 files are under 200 lines (largest 122).
- Names follow `test_<system>_<scenario>_<expected>` and the tests use Arrange/Act/Assert comments.

## Recommended actions
1. Fix M1 (read stderr and exit status of the decode check; negative control with a corrupted copy).
2. Add the exact frame-code compare to the baseline boundary case (M2).
3. Tighten the `evenSampleTimesUs` unit test (M3).
4. Move `launchApp()` into the `try`, close the app before deleting `workDir`, log the swallowed error (L1-L3); ask the tester to check for a leftover `ffmpeg` after a forced export failure.
5. Low items L4-L12 as time allows; none blocks merge.

## Questions for the user
1. Fix M1 and M2 inside T-058, or accept them with a ticket?
   - Khuyến nghị: fix both in T-058; each is a few lines and the negative controls are cheap (corrupted copy; capture 1 frame late). P10/P12 inherit this harness.
   - Hệ quả nếu chọn sai: a truncated or corrupt export passes the cross-phase test (M1); a 1-frame alignment bug could pass SSIM 0.95 on lower-margin P10/P12 cases (M2).
   - Độ tin cậy: cao for M1 (reproduced); trung bình for M2 (margins come from the dev report, not re-run by me).
2. Can the tester confirm that no `ffmpeg` process survives a forced golden failure (for example `EXPORT_TIMEOUT_MS` lowered to 1 s in a scratch copy, then `pgrep -fl vendor/ffmpeg`)?
   - Khuyến nghị: yes, one manual check by the tester after the lock is free; fix L2 only if a process is left.
   - Hệ quả nếu chọn sai: orphan ffmpeg processes and half-written files stay in tmp after failed golden runs, which would also break the "no beto-golden-* left" rule.
   - Độ tin cậy: thấp (I did not run it; the SIGKILL path is read from `project-helpers.ts:51`).
3. Keep `test-results/golden/` as the artifacts dir?
   - Khuyến nghị: move it outside Playwright's `outputDir` when P10/P12 land, so a failing pair survives the next run.
   - Hệ quả nếu chọn sai: a failing pair is wiped by the next `playwright test` run before anyone reads it.
   - Độ tin cậy: cao (`playwright.config.ts` sets `outputDir: 'test-results'`; the dev report notes the same).
