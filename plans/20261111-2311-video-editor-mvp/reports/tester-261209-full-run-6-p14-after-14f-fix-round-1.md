## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (P14 after 14f fix round 1) · Range: none (no git); baseline = reports/tester-261209-full-run-5-p14-after-14f.md
- Typecheck: pass (rc 0) · Lint: pass (rc 0)
- Result: unit 1878 passed / 0 failed (225 files); scripts 253 / 0; e2e 217 passed / 0 failed; golden 18 passed; perf 4 passed (2 project-scale + 2 project-scale-fades); gate:release rc 0 · skipped 0 · flaky 0
- Verdict: **green**. UI-09 passes (8 fade-marker tests). thumbnails-waveform.spec.ts:46 passed in the full run (3.6 s); no failure, so no test-results copy and no re-run was needed.

### Commands (scratchpad = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-run6)
Each command ran as its own line; all rc values are real (no rc=127 this time).
| # | Command | rc | Counts | Output file | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | no errors | .../tester-run6/typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run lint` | 0 | no findings | .../tester-run6/lint.txt | 672a13c6cfa37005 |
| 3 | `npm run test:unit` | 0 | 225 files, 1878 passed (run 5: 224 / 1870; +1 file, +8) | .../tester-run6/test-unit.txt | b02b846840e846b7 |
| 4 | `npm run test:scripts` | 0 | 253 pass, 0 fail, 0 skipped | .../tester-run6/test-scripts.txt | 0c47804d90c6cebd |
| 5 | `npm run e2e:locked` (full) | 0 | **217 passed** (4.6m), 0 failed (run 5: 213; +4) | .../tester-run6/e2e-locked.txt | 70863a213a533414 |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed (2.8m) | .../tester-run6/golden.txt | 9a6f9b7df993c98a |
| 7 | `npm run perf:locked -- tests/perf/project-scale.spec.ts tests/perf/project-scale-fades.spec.ts` | 0 | 4 passed (1.1m) | .../tester-run6/perf.txt | 6bbbffc62003371f |
| 8 | `npm run gate:release` (last, no lock wrapper) | 0 | build ok, "no test hooks in .../out" | .../tester-run6/gate-release.txt | f4dded6d7ea88694 |

Notes:
- Unit count matches the expected 225 files / 1878. Typecheck and lint hashes are identical to run 5. Unit/scripts hashes differ by timings only.
- e2e +4 = fade-markers.spec.ts now 8 tests (4 before; keyboard Enter, keyboard Space, under-12px, wedge pointer). No failed/flaky/skipped marker in the e2e output.
- Gate diff vs run 5: only build times and hashed asset names/sizes (CSS 26.06 to 25.93 kB, JS 947.94 to 948.69 kB). Modules transformed still 243. The CSS shrink fits the 5 pruned tokens.
- Golden per-case `min` SSIM: all 18 case/min pairs identical to run 5 (diff empty); narrowest `burnin-off-with-cues` 0.951486 (0.0015 over 0.95).
- Not run: `npm run test:integration`, perf `media-derived.spec.ts` (not in brief). The unit run prints `WARN project io failed` and `WARN ffprobe exceeded its time limit` as expected log noise from tests that pass.
- Writes: only this report, the scratchpad, and runner output (out/, golden-artifacts/). No test-results directory existed to copy. dist/** untouched.

### Failure / flaky list
None.

### AC-040 perf (p95 ms, pointerup+commit -> after-frame, threshold 100)
| Spec | Run 6 | Run 5 | Dev (fix round 1 report) |
|---|---|---|---|
| project-scale 50 px/s | **15.2** | 15.5 | 15.3 (same run as fades) |
| project-scale 2 px/s | **19.7** | 19.6 | 19.8 |
| project-scale-fades 50 px/s | **15.0** | n/a (new) | 14.9 first / 15.1 second |
| project-scale-fades 2 px/s | **21.7** | n/a (new) | 21.8 first / 20.5 second |
| fades pointermove -> after-frame (50 / 2) | 2.2 / 3.6 | n/a | 2.2 / 3.6 |
| regular pointermove -> after-frame (50 / 2) | 2.1 / 2.7 | 2.1 / 2.7 | n/a |

Requested comparison: against run 5 (15.5 / 19.6) the regular spec is -0.3 / +0.1 ms. Against the dev fades readings (15.1 / 20.5) the fades spec is -0.1 / +1.2 ms; the 2 px/s fades value (21.7) matches the dev's first run (21.8) and sits above their second (20.5), so the dev range 20.5 to 21.8 holds. The fades scene costs about +2.0 ms at 2 px/s over the regular scene in this run (21.7 vs 19.7). All far under 100 ms. This closes run 5's open item: marker draw cost on 200 clips with 400 fades and 20 crossfades is now measured.

### thumbnails-waveform.spec.ts:46
- Full run: PASS (3.6 s, test 42 of 217, same position as earlier runs).
- Tally: 1 FAIL / 10 PASS = 11 attempts (run 3 fail; runs 3 to 5 gave 9 pass; run 6 full pass). No new data on the cause. Status unchanged: observed once, not reproduced in 10 later attempts; not proven a flake, not closed.

### UI-xx verification
| ID | Sub | Result | Evidence |
|---|---|---|---|
| UI-01, UI-02, UI-12 | 14a | PASS | design-tokens.test.ts inside #3 (1878 passed), including the new `every_defined_token_is_used_by_some_css_rule` |
| UI-03 | 14a | PASS | ui-theme-font.spec.ts 2 tests in #5; golden text cases pass in #6 |
| UI-04 | 14c | PASS | toolbar-layout.spec.ts 11 lines in #5 (same as run 5); toolbar-groups.test.ts inside #3 |
| UI-05 | 14b | PASS | ui-icons.spec.ts 4 tests in #5 |
| UI-06 | 14d | PASS | workspace-layout 9, statusbar-overflow 4, ui-controls-states 4 in #5 |
| UI-07 | 14e | PASS | number-format.test.ts inside #3; tests/e2e/effects in #5 |
| UI-08 | 14e | PASS | effects-inspector.spec.ts 5 tests in #5 |
| UI-09 | 14f | **PASS** | fade-markers.spec.ts 8 of 8 in #5 (video wedge :31, audio ramp :44, click :68, keyboard Enter/Space :86 x2, under-12px :102, wedge pointer :116, stale :137); unit timeline-view-model.test.ts and fade-marker-actions.test.ts inside #3; perf fades #7 |
| UI-10 | 14g | PASS | modal-focus-trap lines 13 (11 + 2 export) in #5 |
| UI-11 | all | PASS | golden 18/18, per-case min SSIM identical to run 5; web-preferences.spec.ts 14 in #5; AC-040 above |

UI-xx results are by spec presence and passing lines in the full output, not individual re-runs. The unit reporter does not list per-file lines, so the two new unit files are covered by the 225 / 1878 total, not by name.

### Classification vs run 5
- New failures: none. Pre-existing: none. Flaky: none.
- Counts moved: unit 1870 to 1878 (+8), scripts 253 to 253, e2e 213 to 217 (+4), golden 18 to 18, perf 2 to 4 (+2 fades), gate rc 0 to rc 0.

### Unresolved questions
1. Is P14 releasable now? Khuyến nghị: yes, all 8 commands green; only open item is the single thumbnails-waveform observation (1 in 11). Hệ quả nếu chọn sai: if that flake is a real import-path hang it could appear in a user session; if load-only, holding release costs only time. Độ tin cậy: 85%.
2. Keep the thumbnails-waveform item open? Khuyến nghị: keep open at "1 fail in 11 attempts, cause unknown"; hand to `debugger` with a kept trace if it fails again. Hệ quả nếu chọn sai: closing hides a possible intermittent media-bin job hang; chasing now has no failing artefact. Độ tin cậy: 75% that it is a load flake.
3. Add an en aria-label runtime check for the crossfade marker (dev's open question; not covered by any test run here)? Khuyến nghị: not now; catalog and number-format en tests exist. Hệ quả nếu chọn sai: an en-only wiring typo would pass all 8 commands. Độ tin cậy: 65%.
