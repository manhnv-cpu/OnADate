## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t058-phase-09.md
- Phase: phase-09-golden-ssim-harness-integration (T-058) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (steps 0-8 all done; step 7 PASSES, min SSIM 0.9916)
- Tasks: step 0 done · 1 done · 2 done · 3 done · 4 done · 5 done (ruling R2) · 6 done · 7 done · 8 done
- Files changed (all within OWNED: yes; no git run, so no `git status`; I list what I wrote):
  - `tsconfig.node.json` (+1: `"tests/unit/golden/**/*"`)
  - `tests/golden/golden-frames.ts` (70), `tests/golden/golden-harness.ts` (122), `tests/golden/harness-self-check.spec.ts` (48), `tests/golden/baseline-cuts.spec.ts` (40)
  - `tests/unit/golden/golden-frames.test.ts` (42), `tests/integration/golden/golden-frames.test.ts` (78)
  - `tests/e2e/integration/thumbnails-waveform.spec.ts` (77), `tests/e2e/integration/import-place-export.spec.ts` (61), `tests/e2e/integration/integration-helpers.ts` (19, inside the owned dir, shared drop helper; not in the phase's file list)
  - Not touched: `package.json` (`test:golden` already exists), `src/**`, `PROJECT_STATUS.md`, `plans/*.md`, `docs/**`, `requirements/**`, `.claude/**`.
- Typecheck: `npm run typecheck` rc 0 · Tests: `npm run test:unit` rc 0, 148 files, 1235 passed, 0 failed (was 147/1231 in tester-261127-t025-m2-perf: +1 file, +4 tests, nothing else moved) · Lint: `npm run lint` rc 0
- Also run: `npm run test:integration -- tests/integration/golden` rc 0, 8 passed · `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` rc 0 (twice), 2 passed each · `npm run e2e:locked -- tests/e2e/integration` rc 0, 2 passed · `npm run gate:release` rc 0 ("no test hooks in .../out") · `ls $TMPDIR | rg beto-golden` prints nothing (rg exit 1)
- Not run: full `test:integration` / full `test:e2e` (only the new/related dirs; the phase asks for these). M1 8 GB (dropped by owner 2026-11-27).
- RED evidence: unit `Cannot find module '../../golden/golden-frames'` (rc 1, "no tests") → 4 passed rc 0. Integration `TypeError: extractFrame is not a function` (8 failed, rc 1) → 8 passed rc 0. Self-check `Error: Cannot find module './golden-harness'` (rc 1, "No tests found") → passed rc 0. Steps 5, 6, 7 test existing behaviour: no feature RED exists, so each has mutation proof instead (below).
- Contract: as in the phase, exact spelling: `parseSsimAll`, `evenSampleTimesUs`, `extractFrame`, `ssimOf`, `probeDurationUs` (`tests/golden/golden-frames.ts`); `GoldenCase`, `GoldenResult`, `runGoldenCase` (`tests/golden/golden-harness.ts`). Additions: `goldenArtifactPaths(dir, tUs, fps) -> {preview, export}`, `DEFAULT_MIN_SSIM` (0.95), `DEFAULT_SAMPLE_COUNT` (20), `dropAssetOnTrack` (`tests/e2e/integration/integration-helpers.ts`). `fps` comes from the built project's `settings.fps`.
- Rulings: R1-R5 below
- Needs outside OWNED: none
- Unblocks: P10 (`text-subtitles.spec.ts`), P12 (`effects-transitions.spec.ts`) can call `runGoldenCase`; P12 AC-027 reads `exportDurationUs`
- Deferred / known gaps: see questions; no sample frame lands on a cut boundary in step 7 (Q2)

## Gate (step 0)
`PROJECT_STATUS.md` T-025 row DONE 2026-11-27 with M2 numbers (`reports/tester-261127-t025-m2-perf.md`: AC-015 29.95 fps, AC-016 p95 32.2 ms, AC-008 8.98 s); section "Owner decisions (2026-11-27)" approves P09 start incl. step 7. Gate passed. No ×1.4 factor used.

## Golden numbers (this M2 16 GB, `npm run test:golden`, identical in both runs)
| Case | Preset | min SSIM | mean SSIM | Playwright duration | NFR <= 3 min |
|---|---|---|---|---|---|
| `test_golden_harness_720p_single_clip_...codes_match` (self-check) | 720p | 0.983918 | 0.986005 | 6.3 s, 6.4 s | yes |
| `test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095` (step 7) | 1080p | 0.991551 | 0.992757 | 13.0 s, 12.9 s | yes |

Step 7 per frame (frame:ssim): 1:0.9967 20:0.9918 39:0.9936 57:0.9935 76:0.9921 95:0.9932 114:0.9934 133:0.9925 151:0.9920 170:0.9921 189:0.9923 208:0.9918 226:0.9925 245:0.9926 264:0.9916 283:0.9926 302:0.9929 320:0.9924 339:0.9929 358:0.9927. `exportDurationUs` within 1 frame of 12 s. The "Key Insights" claim that the 1080p base case "almost surely fails" (spike min 0.82) described pre-09a code; with 09a stills min is 0.9916, matching 09a's 0.9889-0.9925. Output files: `.../scratchpad/p09/f-golden1.txt`, `f-golden2.txt`.

Self-check (G-3): preview and export PNG both decode to the code of the timeline frame at 20/20 samples; no `beto-golden-*` left; export duration within one frame of 10 s.

## Evidence files (all under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p09/`)
`s1-red.txt`/`s1-green.txt`, `s2-red.txt`/`s2-green.txt`, `s4-red.txt`/`s4-run1.txt`, `s5-run2.txt`, `s56-run1.txt`, `s7-run1.txt`, final runs `f-lint.txt f-tc.txt f-unit.txt f-int.txt f-golden1.txt f-golden2.txt f-e2e.txt f-gate.txt`, mutation logs in `mutlogs/`.

## Mutation proof (scratch copy `.../p09/mut/`, repo never edited; scripts `mutate.py`, `mutate2.py`, `mutate3.py`)
Each row: one change, the run failed (rc 1) on the named test.
| Key assertion | Mutation | Failing test / assertion |
|---|---|---|
| parse returns the `All:` value | regex takes first number (`R:`) | `parseSsimAll_reads_all_value_from_stderr` |
| parse throws without `All:` | `return 0` instead of throw | `parseSsimAll_without_all_line_throws` |
| samples skip frame 0 | `first = 0` | `evenSampleTimesUs_20_frame_starts_skip_first_and_last` |
| samples skip last frame | `last = frames - 1` | same test |
| count > interior frames throws | check removed | `evenSampleTimesUs_more_samples_than_interior_frames_throws` |
| seek lands on frame k | `-ss` 3 frames late | `extractFrame_seek_frame_equals_select_by_index_bytes_k1/_k150/_k298` |
| off-grid time refused | guard removed | `extractFrame_off_grid_time_throws_and_writes_nothing` |
| SSIM same png = 1 | `return 0.5` | `ssimOf_same_png_twice_equals_1` |
| SSIM neighbours < 1 | `return 1` | `ssimOf_neighbor_frames_below_1` |
| duration in µs | `* 1000` | `probeDurationUs_coded_10s_within_one_frame` |
| self-check frames align | extract 3 frames early | `harness_720p...codes_match` at `expect(mismatches).toEqual([])` |
| self-check leaves no tmp | workDir removal dropped | same test at the `beto-golden-*` assertion (mutated spec cleaned up after itself) |
| step 7 threshold | `>= 0.999` | `two_tracks_cuts_1080p...` (received 0.991551) |
| step 7 sees misaligned preview | capture 3 frames late | same test, min 0.937274 (< 0.95) |
| step 7 export duration | expects 13 s | same test (1 000 000 µs off) |
| AC-010 clip placed on V1 and A1 | audio drop removed | `thumbnails-waveform` poll on clips |
| AC-010 thumbnail background | expects `nourl(` | `.toContain('nourl(')` poll |
| AC-010 waveform pixel | alpha > 255 | waveform poll (`.toBe(true)`) |
| AC-010 reopen spawns none | relaunch on a fresh cache dir | `expect(delta).toBe(0)`: received 7 |
| flow 1080p h264 | 720p radio selected | `expect(video).toMatchObject({...1920x1080})` |
- Equivalent mutant, honest: removing the 1 ms pre-roll in `extractFrame` (`-ss tUs`) still passes the byte-equality test at k = 1, 150, 298 on this fixture (the spike's rounding risk does not show there). The pre-roll stays because the spike (E3) proved it safe and the plan names it.
- Lesson: my first run of the e2e mutations used `npm run test:e2e`, whose `run-awake.mjs` does nothing when started through the symlinked `scripts/` of the scratch copy (rc 0, no tests). I caught it by reading the logs and re-ran with `npm run test:e2e:run`; the rc 0 values from that first attempt are discarded.

## Rulings
- R1 · Ruling: the by-index reference in `test_golden_extractFrame_seek_frame_equals_select_by_index_bytes_k*` uses `trim=start_frame=k:end_frame=k+1`, not `select=eq(n\,k)` · because the vendored ffmpeg has no `select` filter (`ffmpeg -filters`; 09a hit the same) · cost if wrong: none, same by-count semantics.
- R2 · Ruling: AC-010 e2e drops the 1080p video on V1 and `sine-1khz-10s.wav` on A1; thumbnails are checked on the video clip, the waveform on the audio clip · because the timeline draws `ClipWaveform` only when `trackKind === 'audio'` (`TimelineItemView.tsx:63-67`) and `dropAsset` refuses a video asset on an audio track (`timeline-actions.ts:104`); no detach-audio command exists, so a video clip never shows a waveform and the plan's single-clip form cannot pass (first run: 0 `.timeline-wave` in the DOM) · cost if wrong: if the owner wants a video clip's own audio drawn, that is a P05 change and this test is then too weak (Q1).
- R3 · Ruling: `extractFrame` throws `RangeError` when `tUs` is not `frameToUs(k, fps)` · because the `fps` parameter in the contract needs a use, and a non-frame-start time silently picks a neighbouring frame · cost if wrong: one guard to drop.
- R4 · Ruling: the self-check also asserts code == timeline frame (not only preview == export) · because equal-but-shifted pictures would pass the plan's check · cost if wrong: none (it passed 20/20).
- R5 · Ruling: reopen is measured as `(spawnCount − stillFrameCount)` read right after `relaunch` (new process, before the project is opened) and again 1.5 s after thumbnails and waveform are back; delta must be 0 · because owner 2026-11-26 (09a stills spawn their own ffmpeg); the fresh-cache mutation gives 7, so the check can fail · cost if wrong: a spawn between process start and the first read is not seen.

## Notes for the planner / PM (not edited by me)
- Phase-09 "Key Insights" first bullet and Risk "T-011 chưa quyết → bước 7 đỏ" are stale after 09a; step 7 is green.
- Test names: `it.each` gives the three byte-equality cases the suffix `_k1`, `_k150`, `_k298`; the tester's name-baseline compare should expect that.
- `gate:release` leaves `out/` as a release (hook-free) build; the next `e2e:locked`/`test:golden` rebuilds with hooks.
- Artifacts: `test-results/golden/<name>/` is inside Playwright's `outputDir`, which Playwright empties at the start of every run (any project). Fine for the same-run reading the self-check does; a failing pair must be read before the next run.

## Unresolved questions
1. Should a video clip's own audio show a waveform on the timeline (R2)? Today only audio assets on audio tracks do, so AC-010 "thumbnail và waveform" is met per asset kind, not per video clip.
   - Khuyến nghị: accept per-kind for P09 (FR-007 says "vẽ trên timeline", US-006 is about choosing segments); open a low ticket for P05/P14 to draw the embedded audio of a video clip if the owner wants it.
   - Hệ quả nếu chọn sai: if the owner reads AC-010 as "every imported video shows a waveform", AC-010 is only partly verified and this test would pass while that case is untested.
   - Độ tin cậy: trung bình (wording of AC-010 is short; I found no detach/embedded-waveform decision in the plan).
2. Step 7's 20 even samples never land on a cut: nearest are frames 57 (V2 starts 60), 114/133 (V1 cut 120), 151 (V2 ends 150), 245 (V1 cut 240). Add a second explicit-times case at frames 59/60, 119/120, 149/150, 239/240?
   - Khuyến nghị: yes, one extra `sampleTimesUs` case (~13 s, `GoldenCase.sampleTimesUs` already supports it); I did not add it because the phase fixes one base case with `evenSampleTimesUs`.
   - Hệ quả nếu chọn sai: an off-by-one at a cut (preview vs export disagree on which clip owns the boundary frame) passes the golden test unseen, and P10/P12 build on it.
   - Độ tin cậy: cao that the gap exists; trung bình that boundary frames will pass (not measured).
3. Close T-058 as `done`? All 8 success-criteria rows have evidence in this report (G-1, G-2, G-3, NFR-004, AC-010, G-4, NFR 3 min, no test hook / no tmp junk); the plan said `partial` only if the NFR-004 row was missing.
   - Khuyến nghị: PM marks P09 done and records AC-010 as "met per asset kind" with Q1 as the caveat.
   - Hệ quả nếu chọn sai: marking done while Q1/Q2 stay open overstates AC-010 and the boundary coverage; keeping partial delays P10/P12 for no technical reason.
   - Độ tin cậy: trung bình.
4. Is one run per case on a shared M2 enough as the NFR timing evidence (13.0 s / 6.4 s vs the 3 min limit, load unrecorded)?
   - Khuyến nghị: yes; the margin is about 14x and two runs gave the same SSIM to 6 digits.
   - Hệ quả nếu chọn sai: very low; a 4K-heavy P12 case would need its own timing.
   - Độ tin cậy: cao.

## Boundary case (PM ruling on Q2, 2026-11-27)
- Added to `tests/golden/baseline-cuts.spec.ts` (now 53 lines): `test_golden_two_tracks_cuts_1080p_boundary_frames_ssim_ge_095`. It uses the same composition (`buildCuts`), preset 1080p, explicit `sampleTimesUs` = `frameToUs(k, 30)` for k = 59, 60, 119, 120, 149, 150, 239, 240, and threshold 0.95 (`DEFAULT_MIN_SSIM`). Nothing loosened.
- Result: PASS in both runs of `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` (rc 0, rc 0; 3 passed each; files `.../scratchpad/p09/b-golden1.txt`, `b-golden2.txt`). Per-frame SSIM (frame:ssim), identical in both runs: 59:0.9934 60:0.9917 119:0.9932 120:0.9924 149:0.9928 150:0.9919 239:0.9924 240:0.9925. min 0.991731. Duration 10.8 s per run (limit 3 min). The 20-frame case (12.9 s, 13.1 s, min 0.991551) and the self-check (6.3 s) are unchanged. No artifact pairs were saved, because no frame scored < 0.95.
- `npm run lint` rc 0 (`b-lint.txt`), `npm run typecheck` rc 0 (`b-tc.txt`).
- Mutation (scratch copy, repo untouched): preview captured 1 frame late (`capture(page, tUs + 33333, ...)`), `mutlogs/b1-boundary-preview-1-frame-late.txt`, rc 1. The boundary case fails with min 0.940481: 59:0.9455 60:0.9729 119:0.9615 120:0.9737 149:0.9405 150:0.9711 239:0.9585 240:0.9736 (< 0.95 at 59 and 149 and 239). The failing pair paths in the message point to `.../scratchpad/p09/mut/test-results/golden/baseline-cuts-1080p-boundaries`. The 20-frame case also goes red with that mutation (min 0.948247).
- Q1 closed: per-kind waveform accepted for P09 (owner informed). Q2 closed by this section.

## Fix round 1 (owner approved; code-reviewer-261127-t058-phase-09-review.md + tester-261127-t058-verify.md Q3)
Evidence dir: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p09/` (`fix1-*.txt`, mutation logs `mutlogs/fix1-*.txt`, scripts `mutate5-7.py`). Still only OWNED paths; one new file `tests/golden/golden-codes.ts` (15 lines, shared frame-code reader).

Final runs, all after the last edit, all rc 0:
| Command | rc | Result | File |
|---|---|---|---|
| `npm run typecheck` | 0 | | `fix1-tc.txt` |
| `npm run lint` | 0 | | `fix1-lint.txt` |
| `npm run test:unit` | 0 | 148 files, 1238 passed (+3 tests: M3) | `fix1-unit.txt` |
| `npm run test:integration -- tests/integration/golden` | 0 | 8 passed | `fix1-int.txt` |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` x2 | 0, 0 | 3 passed each: 20-frame 14.0/14.1 s, boundary 11.1/11.4 s, self-check 6.3/6.3 s | `fix1-golden1.txt`, `fix1-golden2.txt` |
| `npm run e2e:locked -- tests/e2e/integration` | 0 | 2 passed | `fix1-e2e.txt` |
| `npm run gate:release` (last) | 0 | "no test hooks in .../out" | `fix1-gate.txt` |
`ls $TMPDIR | rg "beto-(golden|frames)"` prints nothing. SSIM numbers unchanged; the new code assertions pass on the real code (every preview and export picture carries the expected source frame code in both baseline cases).

Closure table
| Finding | Change (file:line) | Evidence / mutation (scratch copy) |
|---|---|---|
| M1 decode check blind | `import-place-export.spec.ts:59-61`: `spawnSync`, `status === 0` and `stderr.trim() === ''` | 400 bytes flipped in the export before the check: FAIL at line 65 of the mutated file, stderr `[h264 ...] Invalid NAL unit size` (`fix1-m1-byte-flipped-export.txt`); unflipped: passes |
| M2 baseline SSIM-only | `baseline-cuts.spec.ts:30-47` (`expectedCode`, `frameCodeMismatches`), asserted at `:60` and `:75`, both cases run with `keepArtifacts: true`; shared reader `golden-codes.ts`; self-check now uses it | preview captured 1 frame late: both cases FAIL on the code assert first, e.g. `frame 1: preview 2 export 1 want 1`, `frame 20: preview 21 export 20 want 20` (`fix1-m2-preview-1-frame-late.txt`) |
| M3 spread not pinned | `golden-frames.test.ts:37-62`: exact 20-sample list (frames 1,20,39,...,358), gaps differ <= 1 frame, `count === 1` -> frame 179, `count === available` (28) -> frames 1..28 | `evenSampleTimesUs` returning consecutive 1..20: FAIL `..._evenly_spread_from_frame_1_to_358` (`fix1-m3-consecutive-1-to-20.txt`) |
| Tester Q3 explicit times | `baseline-cuts.spec.ts:74` boundary case asserts `ssims.map(tUs)` equals the requested times; `:59` the 20-frame case equals `evenSampleTimesUs(12 s, 20, 30)` | harness ignoring `sampleTimesUs`: FAIL at `:74` (Expected 8 / Received 20) (`fix1-q3-explicit-times-ignored.txt`) |
| L1 workDir leak on launch failure | `golden-harness.ts:103` `launchApp()` moved inside `try`; `workDir` removed in `finally` | by reading; launch failure path has no test |
| L2 / reviewer Q2 orphan ffmpeg | `golden-harness.ts:74-97` `shutDown`: failed run is killed (not closed), `jobPids` read first and killed after; `:141-142` app closed BEFORE `rmSync(workDir)` | forced failure `EXPORT_TIMEOUT_MS = 1_000`. Before the fix: the test hung 3.0 min (test timeout, then "Worker teardown timeout of 180000ms"), because `closeApp` waits on the "export is running" quit guard (`fix1-l2-forced-export-timeout.txt`); `pgrep -fl vendor/ffmpeg` (7 pids excluded) printed nothing afterwards, so no orphan, but only because Playwright killed the worker. After the fix: fails in 4.0 s with `export did not finish within 1000 ms`, stderr `golden: killing ffmpeg still running at shutdown: 76108`, `pgrep -fl vendor/ffmpeg` empty, no `beto-golden-*` left (`fix1-l2-forced-export-timeout-after-fix.txt`). This was a real defect (hang), more than the reviewer's L2 guess. |
| L3 bare catch | `golden-harness.ts:82-84` logs `graceful close failed`; the original error is rethrown from the `catch (err)` at `:137-139`; `disposeApp` swallows its own errors | covered by the forced failure above (original `export did not finish` error kept) |
| L4 two Maps, dead fallbacks | `golden-harness.ts:111` one array `samples` of `{tUs, preview, export}`; `?? ''` and `if (!from) continue` gone | golden x2 rc 0 |
| L5 fixed 1.5 s sleep | `thumbnails-waveform.spec.ts:76-77`: `.media-bin-job` count 0, then poll `jobPids` until `[]`, then read the counter | earlier mutation (fresh cache -> 7 spawns) is the same assertion; e2e rc 0; not re-run as a mutation |
| L6 no fail-fast | `integration-helpers.ts:22-32` `waitForExportOutcome`; used at `import-place-export.spec.ts:50` and `golden-harness.ts:58` | export to a missing folder: FAIL in 2.1 s `export failed: VALIDATION_ERROR` instead of a 150 s wait (`fix1-l6-export-fails-fast.txt`) |
| L9 tmp prefix | `tests/integration/golden/golden-frames.test.ts:16` `beto-frames-it-` | `rg beto-golden tests` now hits only the harness and the self-check filter |
Not done, backlog T-059: L7, L8, L10, L11, L12.

Unresolved questions (new): none.
