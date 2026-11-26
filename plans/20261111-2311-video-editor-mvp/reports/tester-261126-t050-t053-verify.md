## Summary
- Mode: run (+ baseline refresh) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all, in the requested order · Range: none (no git). Classification by the 261124 all-green report plus the dev's rename table.
- Outputs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t050/ (files named below). Runs 2026-11-26 08:05 to 08:08 local.
- Workspace note: the repo has no `.claude/`; `WS` resolved to /Users/nguyenvanmanh/AI-Workspace (has `.claude/`). Report path was given by the caller.
- Typecheck: pass · Lint: pass
- Result: unit 1145 passed, 0 failed, 0 skipped, 0 flaky · integration 136 passed, 1 skipped, 0 failed · e2e (one spec) 1 passed · gate pass · Verdict: **green** (full e2e suite not run, see Not run)
- Failures: none. Nothing to classify new vs pre-existing.
- Not run: the other 24 e2e spec files (112 tests exist; only `startup-sweep.spec.ts` was requested, so the full e2e suite was not run). The skipped integration test is `test_export_60min_beepflash_av_offset_le_1_frame` (`it.runIf(BETO_LONG==='1')`), the same skip as in the 261124 run.
- Coverage: not requested

## Commands
| # | Command | rc | Result | Output | sha256 (16) |
|---|---|---|---|---|---|
| 1a | `npm run typecheck` | 0 | tsc node + web, no output | t050/typecheck.txt | 19eb51a1dc1b7487 |
| 1b | `npm run lint` | 0 | eslint, no output | t050/lint.txt | 672a13c6cfa37005 |
| 2 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=t050/unit.json` | 0 | Test Files 136 passed (136); Tests 1145 passed (1145); 12.10s | t050/unit.txt | 250eb1fb2f2a2bcb |
| 3 | `npm run test:integration -- --reporter=default --reporter=json --outputFile.json=t050/integration.json` | 0 | Test Files 21 passed (21); Tests 136 passed, 1 skipped (137); 117.40s | t050/integration.txt | 083a6d10692cb603 |
| 4 | `npm run e2e:locked -- tests/e2e/export/startup-sweep.spec.ts` | 0 | 1 passed (1.0s): `test_startup_sweeps_export_tmp_entries_left_by_a_crashed_export` (build ran first, `BETO_TEST_HOOKS=1`) | t050/e2e-startup-sweep.txt | a1cfa82469ad190c |
| 5 | `npm run gate:release` (after step 4) | 0 | last line `no test hooks in /Users/nguyenvanmanh/AI-Workspace/src/OnADate/out` | t050/gate.txt | f612061e111b0d33 |
| 6 | `npx playwright test --list --project=e2e` (names only) | 0 | Total: 112 tests in 25 files | t050/e2e-list.txt | not computed |

The extra reporter flags only add JSON output for names. The repo's `.vitest/json/output.json` mtime was unchanged before and after the unit and integration runs (1795492428).

## Expectations check
- Unit 1145: met. The dev's 1144 to 1145 delta is confirmed by the name diff below.
- Integration 136 passed + 1 skipped: met. The 137 names were identical to the 261124 run except the 4 `part-file-safety` titles, now suffixed `(lower)` and `(upper)` (`comm` of `t046/integration.json` vs `t050/integration.json`).

## Baseline refresh
Written with `cp -n`; the older baselines were not touched.
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261126b.txt · 1145 lines · sha256 a6ed209d3acecf13
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/e2e-names-261126b.txt · 112 lines · sha256 485eeda2e837a748 (same digest as e2e-names-261126.txt: e2e names unchanged)
- Format: the same as the 261126 files (unit: `file :: ancestor titles test title`, from the vitest JSON via the existing `t046/names.py`, `LC_ALL=C` sorted; e2e: `playwright --list` lines, indent removed, `LC_ALL=C` sorted, line numbers kept). Both 261126 files were already in this order (`sort -c` passes).

### Diff 261126 to 261126b (unit, multiset-aware `comm`)
Removed 12, added 13, net +1 = 1145. E2E: removed 0, added 0.

| Removed (count) | Mapped to | In dev table |
|---|---|---|
| `cache-manager.test.ts` `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` (1) | `test_cacheClear_proxies_scope_keeps_thumbs_and_all_scope_removes_derived_media_but_keeps_export_tmp` (1) | yes |
| `export-publish.test.ts` `test_finalizeExportOutput_link_not_supported_and_no_target_publishes_by_rename` (5) | the same name with `(ENOSYS)`, `(ENOTSUP)`, `(EOPNOTSUPP)`, `(EPERM)`, `(EXDEV)` (5) | yes |
| `export-service-temp-files.test.ts` `test_exportService_start_source_clip_named_like_the_part_survives_the_start` (2) | with `(Trip.part.mp4)`, `(trip.part.mp4)` (2) | yes |
| `run-job-steps-verify.test.ts` `test_runJobSteps_unreadable_frame_count_fails_closed` (4) | with `("")`, `("300.5\n")`, `("N/A\n")`, `("lots\n")` (4) | yes |

Added with no removed counterpart: 1, `export-tmp-sweep.test.ts` `test_sweepExportTmp_root_that_is_a_symlink_is_not_followed_and_its_target_is_untouched` (the dev's new RED test).

- **Finding: none.** Every removed name maps to a renamed one in the dev's table. No removal outside the table, no unit test lost.
- Integration (not in the unit baseline): the 2 old `part-file-safety` names map to 4 suffixed names, as in the table.
- Resolves an open question from the 261124 report: the "3 duplicate unit names" there were real `it.each` cases without a placeholder (5, 2 and 4 same-named tests). They now have unique titles. `sort | uniq -d` on the baselines: 3 duplicated names in unit-names-261126.txt, 0 in unit-names-261126b.txt.
- Suspicion only (not verified): the one new test's RED-before-fix claim is from the dev report; I did not re-run it against the old source (no edits allowed).

## Limits
- One run per suite, no re-runs. No timing-flakiness data.
- The 3 changed source or test areas (`export-tmp-sweep.ts`, `cache-manager.ts`, test files) are covered by the unit and integration runs above; the symlink-root case has no e2e coverage (the dev's own note).

## Unresolved questions
1. Should the full e2e suite (112 tests) be run now, after the `export-tmp-sweep.ts` and `cache-manager.ts` change?
   - Khuyến nghị: yes, once before P09 closes. Only the one export spec was requested and it passes, but `cache-manager.ts` is used by other flows.
   - Hệ quả nếu chọn sai: a regression in another e2e flow would show up only at the next full run.
   - Độ tin cậy: medium. Unit and integration cover `cache-manager`; e2e use of `exportTmp` is limited to the startup-sweep spec as far as I saw, not checked across all specs.

## Full e2e (2026-11-26)
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: whole e2e suite + gate:release · Range: none (failures would be unclassified; there were none)
- Command 1: `npm run e2e:locked` · rc=0 · duration 159s (Playwright 2.6m) · output /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t050/e2e-full.txt · sha256 52dc44ffb3323318
- Result: 112 passed, 0 failed, 0 skipped, 0 flaky · Verdict: green
- Baseline compare: 112 passed on 2026-11-25 (tester-261124-t046-p08-verify.md). Test names parsed from the output (112) are identical to reports/test-name-baselines/e2e-names-261126b.txt (diff empty, 112 lines each).
- Touched-area specs all pass: export.spec.ts 1-4, startup-sweep.spec.ts 5, cache-limit-setting.spec.ts 6, import.spec.ts 7-10.
- Command 2: `npm run gate:release` · rc=0 · duration 1s · output /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t050/gate-release.txt · sha256 7523d16e3f714dfc. Clean + electron-vite build passed; `check:test-hooks` printed "no test hooks in .../out".
- Side effect: gate:release cleans and rebuilds out/ as a release build (no test hooks). The next e2e run rebuilds it (test:e2e:run runs electron-vite build with BETO_TEST_HOOKS=1).
- Not run: unit and integration (already run earlier in this report; not asked here). No re-runs needed, no failures.
- Limits: one run, no timing-flakiness data; symlink-root case in export-tmp-sweep still has no e2e coverage (dev's note). Orphan node pids untouched.
- Resolves the unresolved question 1 above (full e2e run): green, no regression from the export-tmp-sweep.ts / cache-manager.ts change in any e2e flow.
- Unresolved questions: none.
