## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (P14 after T-083 fix round 2, T-084, T-085 + fix round 1) · Range: none (no git); baseline = reports/tester-261209-full-run-6-p14-after-14f-fix-round-1.md
- Typecheck: pass (rc 0) · Lint: pass (rc 0)
- Result: unit 1963 passed / 0 failed (232 files); scripts 253 / 0; e2e 233 passed / 0 failed; golden 18 passed; perf 4 passed; gate:release rc 0 · skipped 0 · flaky 0
- Verdict: **green**. No failure, so no test-results copy and no re-run was needed (no test-results directory exists).

### Commands (scratchpad = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-run7)
Each command ran on its own line; all rc values are real. `*:locked` and `gate:release` were not wrapped in with-out-lock (gate:release calls the lock itself inside its script).
| # | Command | rc | Counts | Output file | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | no errors | .../tester-run7/typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run lint` | 0 | no findings | .../tester-run7/lint.txt | 672a13c6cfa37005 |
| 3 | `npm run test:unit` | 0 | 232 files, 1963 passed (run 6: 225 / 1878; +7 files, +85) | .../tester-run7/test-unit.txt | 10060d095da4a0d5 |
| 4 | `npm run test:scripts` | 0 | 253 pass, 0 fail, 0 skipped | .../tester-run7/test-scripts.txt | 01f07a9bfddc1ee6 |
| 5 | `npm run e2e:locked` (full) | 0 | **233 passed** (4.9m), 0 failed (run 6: 217; +16) | .../tester-run7/e2e-locked.txt | 0857fcb76145bfe5 |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed (2.9m) | .../tester-run7/golden.txt | bd5b05e357a2c1f8 |
| 7 | `npm run perf:locked -- tests/perf/project-scale.spec.ts tests/perf/project-scale-fades.spec.ts` | 0 | 4 passed (1.1m) | .../tester-run7/perf.txt | e21c1414af47f639 |
| 8 | `npm run gate:release` (last) | 0 | build ok, "no test hooks in .../out" | .../tester-run7/gate-release.txt | 3abf3ca58b919552 |
| 9 | `rg -c "firstRenderLocale\|notifyError\|__TEST_HOOKS__" out/renderer out/main` (after #8) | 1 (no match) | **0 hits** in every file | .../tester-run7/hook-count.txt (empty) | n/a |
| extra | `npx vitest run --project unit tests/unit/main/jobs/job-runner-limits.test.ts` | 0 | 9 passed | .../tester-run7/job-runner-limits-solo.txt | b3bece5ed25f7eb4 |

Notes:
- Unit count matches the expected 232 files / 1963 exactly. Typecheck and lint hashes are identical to run 6 (no output either way).
- e2e +16: settings.spec.ts 5 + settings-fields.spec.ts 6 (11 settings), export-default-quality.spec.ts 3, plus 2 more from the T-083 round 2 / T-085 additions (not individually attributed; the dev reports list N1 +2 marker tests, and the toolbar/icon/other counts moved). All new e2e lines present and passing:
  - settings.spec.ts:16, :26, :46 (`language_choice_is_applied_at_next_start`, the `firstRenderLocale` test), :62 (crossfade aria-label in EN), :78
  - settings-fields.spec.ts:13, :34, :53 (>1024 GB never sent), :71, :82, :97 (toast, 9.0 s)
  - export-default-quality.spec.ts:31, :44, :59
  - cache-limit-setting.spec.ts:20 also passes.
- Gate release hook check: gate's own `check:test-hooks` passed. Independent `rg` over out/renderer and out/main for `firstRenderLocale|notifyError|__TEST_HOOKS__` found 0 hits (rc 1). Also 0 hits for `BETO_TEST_HOOKS|__BETO` in out/main, out/renderer, out/preload. Sanity: the same `rg` does find `createRoot|settings:get` in out/renderer (10) and out/main (4), so the tool works on these files. Build: 261 modules transformed in the renderer (run 6: 243), main 223.16 kB, JS 973.08 kB, CSS 27.50 kB.
- Golden: per-case min SSIM is not printed in the golden output file (run 6's per-case table used another source), so I did not compare it. 18/18 pass at the specs' own threshold. Not compared: stated, not assumed equal.
- The unit run prints the same expected log noise as run 6. The unit reporter does not list per-file lines, so the new unit files (switch guard, settings-model, notify-store, saved-locale, i18n-coverage) are covered by the 232 / 1963 total, not by name.
- Not run: `npm run test:integration`, perf `media-derived.spec.ts` (not in brief).
- Writes: only this report, the scratchpad, and runner output (out/, golden-artifacts/). dist/** untouched.

### Failure / flaky list
None.

### Tracked items
- `tests/e2e/integration/thumbnails-waveform.spec.ts:46`: PASS in the full run (3.6 s, test 45 of 233). Tally: 1 FAIL / 11 PASS = 12 attempts. Unchanged status: seen once (run 3), not reproduced in 11 later attempts; cause unknown, not closed.
- `tests/unit/main/jobs/job-runner-limits.test.ts` (JOB_STALLED seen once by a dev): passed inside the full unit run (no failure in 1963) and passed alone, 9/9. Tally from this session: 0 fail / 2 pass; known data = 1 dev-observed fail under load, passes on rerun. Not closed; I did not read the test body.

### AC-040 perf (p95 ms, pointerup+commit -> after-frame, threshold 100)
| Spec | Run 7 | Run 6 |
|---|---|---|
| project-scale 50 px/s | **15.1** | 15.2 |
| project-scale 2 px/s | **19.3** | 19.7 |
| project-scale-fades 50 px/s | **15.3** | 15.0 |
| project-scale-fades 2 px/s | **21.9** | 21.7 |
| fades pointermove -> after-frame (50 / 2) | 2.2 / 3.6 | 2.2 / 3.6 |
| regular pointermove -> after-frame (50 / 2) | 2.0 / 2.8 | 2.1 / 2.7 |

Deltas vs run 6: regular -0.1 / -0.4 ms, fades +0.3 / +0.2 ms. All far under 100 ms; no regression. The fades spec now also asserts 20 active crossfades and at least 4 crossfade markers in the DOM (round 2, L-B), and still passes.

### UI-xx verification
| ID | Result | Evidence |
|---|---|---|
| UI-01, UI-02, UI-12 | PASS | design-tokens.test.ts inside #3 (232 files green) |
| UI-03 | PASS | ui-theme-font.spec.ts in #5; golden text cases pass in #6 |
| UI-04 | PASS | toolbar-layout.spec.ts in #5 (new icon-only gear button breaks no layout test); toolbar-groups.test.ts inside #3 |
| UI-05 | PASS | ui-icons.spec.ts in #5; icons.test.ts (with `settings`) inside #3 |
| UI-06 | PASS | workspace-layout, statusbar-overflow, ui-controls-states in #5 |
| UI-07, UI-08 | PASS | number-format.test.ts inside #3; tests/e2e/effects, effects-inspector.spec.ts in #5 |
| UI-09 | PASS | fade-markers.spec.ts in #5 (including N1 tests: Cmd+Z and key S still work with a marker focused); fade-marker-actions.test.ts inside #3; perf fades #7 |
| UI-10 | PASS | modal-focus-trap lines in #5, plus settings-fields.spec.ts:82 (Settings dialog focus trap) and :71 (Escape returns focus) |
| UI-11 | PASS | golden 18/18 in #6; web-preferences.spec.ts in #5; AC-040 above |

Results are by spec presence and passing lines in the full output, not individual re-runs.

### Classification vs run 6
- New failures: none. Pre-existing: none. Flaky: none.
- Counts moved: unit 1878 to 1963 (+85, +7 files), scripts 253 to 253, e2e 217 to 233 (+16), golden 18 to 18, perf 4 to 4, gate rc 0 to rc 0, hook counts 0.

### Unresolved questions
1. Is P14 releasable now? Khuyến nghị: yes on this evidence; all 8 commands green and the test-hook grep is 0. Hệ quả nếu chọn sai: the open items are the 1-in-12 thumbnails observation and the single dev-seen job-runner-limits stall; both could appear as an intermittent red. Độ tin cậy: 85%.
2. Keep both flake items open? Khuyến nghị: yes, thumbnails-waveform at "1 fail in 12, cause unknown" and job-runner-limits at "1 dev-observed under load"; hand either to `debugger` with a kept trace if it fails again. Hệ quả nếu chọn sai: closing hides a possible intermittent hang or a timing test that is too tight. Độ tin cậy: 75% that both are load flakes.
3. Golden per-case min SSIM was not compared (not in the output file). Khuyến nghị: keep the 18/18 pass at the spec threshold as the gate; if the per-case margin table matters, name the source and I compare it. Hệ quả nếu chọn sai: a slow SSIM drift (narrowest case was 0.0015 over threshold in run 6) would pass until it crosses 0.95. Độ tin cậy: 70%.
