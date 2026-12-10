## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (P14 after 14f / T-083) · Range: none (no git); baseline = reports/tester-261209-full-run-4-p14-after-fix-round-1.md
- Typecheck: pass (rc 0) · Lint: pass (rc 0)
- Result: unit 1870 passed / 0 failed; scripts 253 / 0; e2e 213 passed / 0 failed; golden 18 passed; perf project-scale 2 passed; gate:release rc 0 · skipped 0 · flaky 0
- Verdict: **green**. UI-09 passes (4 fade-marker tests). thumbnails-waveform.spec.ts:46 passed in the full run (3.5 s); no failure, so no test-results copy and no re-run was needed.

### Commands (scratchpad = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-run5)
| # | Command | rc | Counts | Time | Output file | sha256 (16) |
|---|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | no errors | 4s | .../tester-run5/typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run lint` | 0 | no findings | 3s | .../tester-run5/lint.txt | 672a13c6cfa37005 |
| 3 | `npm run test:unit` | 0 | 224 files, 1870 passed (run 4: 1866; +4) | 17s | .../tester-run5/test-unit.txt | 6b15b1f9445d0afd |
| 4 | `npm run test:scripts` | 0 | 253 pass, 0 fail, 0 skipped | 3s | .../tester-run5/test-scripts.txt | 026cce5f987ec426 |
| 5 | `npm run e2e:locked` (full) | 0 | **213 passed**, 0 failed (run 4: 209; +4) | 270s | .../tester-run5/e2e-locked.txt | ba9e0dd0697b3d6c |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed | 174s | .../tester-run5/golden.txt | 256b785c63d3e583 |
| 7 | `npm run perf:locked -- tests/perf/project-scale.spec.ts` | 0 | 2 passed | 35s | .../tester-run5/perf-project-scale.txt | 69edc55472155e5b |
| 8 | `npm run gate:release` (last, no lock wrapper) | 0 | build ok, "no test hooks in .../out" | 1s | .../tester-run5/gate-release.txt | e96cd8d9860003be |

Notes:
- First attempt of step 1 returned rc=127 for all four (same shell word-splitting mistake as run 4; `command not found`, nothing ran). Re-run with `eval`; the table shows the valid run.
- Typecheck and lint hashes are identical to run 4. Unit and scripts hashes differ only through timings; counts are as stated.
- Gate hash differs from run 4 only by bundle content (`diff` vs run 4: modules transformed 241 to 243, hashed CSS/JS asset names and sizes, i.e. 14f code); no other line differs.
- e2e full run includes tests/e2e/effects (5 tests, effects-inspector.spec.ts) and tests/e2e/audio (4 tests). Playwright summary line `213 passed (4.5m)`. The "skipped" word appears only in 4 test names (dialog-skipped-paths, subtitle-errors); no skipped/flaky marker in the output.
- Not run: `npm run test:integration`, perf `media-derived.spec.ts` (not in brief; existing `test.skip` without `BETO_REAL_MEDIA_DIR`). Nothing written outside the scratchpad, this report, out/, test-results/ and golden-artifacts/ (golden runner). dist/** untouched.

### Failure / flaky list
None.

### AC-040 re-measure (perf project-scale, p95 ms, threshold 100; scene has no fades)
| Metric | Run 4 | Run 5 | Dev run (14f report) |
|---|---|---|---|
| 200 clips 50 px/s, pointerup+commit -> after-frame | 14.8 | **15.5** | 15.1 |
| 200 clips 2 px/s, pointerup+commit -> after-frame | 19.4 | **19.6** | 19.7 |
| pointermove -> after-frame (50 / 2 px/s) | n/a in run 4 report | 2.1 / 2.7 | 2.0 / 2.7 |

Delta +0.7 ms and +0.2 ms against run 4, both far under 100 ms. Caveat: the scene has no fades, so this covers only the added `activeCrossfadesByTo` and per-clip `fadeDurationUs` scan, not the cost of drawing markers. Fade-marker render cost is not measured by any perf test.

### thumbnails-waveform.spec.ts:46
- Full run: PASS (3.5 s, test 42 of 213, same position as runs 3 and 4).
- Tally over runs 3 to 5: 1 FAIL (run 3 full) / 9 PASS (run 3 solo x2, run 4 repeat x5 + full x1, run 5 full x1) = 10 attempts. No new data point for a cause.
- Status unchanged: "observed once, not reproduced in 9 later attempts"; not proven a flake, not closed.

### UI-xx verification
| ID | Sub | Result | Evidence |
|---|---|---|---|
| UI-01, UI-02, UI-12 | 14a | PASS | design-tokens.test.ts inside #3 (1870 passed, 0 failed) |
| UI-03 | 14a | PASS | ui-theme-font.spec.ts 2 tests in #5; golden text cases pass in #6 |
| UI-04 | 14c | PASS | toolbar-layout.spec.ts 11 lines in #5 (5 tests + 1 test x 6 viewport lines; same 11 as run 4); toolbar-groups.test.ts inside #3 |
| UI-05 | 14b | PASS | ui-icons.spec.ts 4 tests in #5 |
| UI-06 | 14d | PASS | workspace-layout.spec.ts 9, statusbar-overflow.spec.ts 4, ui-controls-states.spec.ts 4, all pass in #5 |
| UI-07 | 14e | PASS | number-format.test.ts inside #3; tests/e2e/effects in #5 |
| UI-08 | 14e | PASS | effects-inspector.spec.ts 5 tests in #5 |
| UI-09 | 14f | **PASS (now applicable)** | tests/e2e/timeline/fade-markers.spec.ts, 4 of 4 in #5: video fade-in wedge width matches duration (:31), audio clip fade ramp width matches duration (:44), crossfade marker click selects previous clip and focuses crossfade field (:59), stale crossfade shows no marker (:79); unit timeline-view-model.test.ts inside #3 |
| UI-10 | 14g | PASS | modal-focus-trap.spec.ts 11 tests + modal-focus-trap-export.spec.ts 2 tests in #5 |
| UI-11 | all | PASS | golden 18/18 (#6); per-case `min` SSIM for all 18 identical to run 4 (diff of case/min pairs empty); narrowest margin `burnin-off-with-cues` 0.951486 (0.0015 over 0.95), same as runs 3 and 4; web-preferences.spec.ts 14 tests in #5; AC-040 above |

UI-xx results are by spec presence and passing lines in the full output, not individual re-runs.

### Classification vs run 4
- New failures: none. Pre-existing: none. Flaky: none.
- Counts moved: unit 1866 to 1870 (+4, view-model tests), scripts 253 to 253, e2e 209 to 213 (+4, fade-markers.spec.ts), golden 18 to 18, gate rc 0 to rc 0.

### Unresolved questions
1. Is P14 releasable now? Khuyến nghị: yes, all 8 commands green including UI-09; the only open item is the single thumbnails-waveform observation. Hệ quả nếu chọn sai: if that flake is a real import-path hang, it could surface in a user session; if it is load-only, blocking release costs nothing but time. Độ tin cậy: 85%.
2. Add a perf case with fades/crossfades in the scene? Khuyến nghị: yes, a small variant of project-scale with a fade on each clip, since AC-040 currently cannot see marker draw cost. Hệ quả nếu chọn sai: a render regression from many markers on a large project would go unmeasured; cost of adding is one perf spec. Độ tin cậy: 70% (200 clips with markers is a plausible heavy case, but markers are only a few DOM nodes per clip).
3. Keep the thumbnails-waveform item open? Khuyến nghị: keep it open at "1 fail in 10 attempts, cause unknown"; hand to `debugger` with a kept trace if it fails again in any full run. Hệ quả nếu chọn sai: closing hides a possible intermittent media-bin job hang; chasing now has no failing artefact to read. Độ tin cậy: 75% that it is a load flake.
