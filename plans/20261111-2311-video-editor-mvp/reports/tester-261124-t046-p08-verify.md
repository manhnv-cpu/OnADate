# T-046 P08 verify (core + segment + security, fix rounds 1-3) · tester

## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all, in the requested order · Range: none (no git range given; classification by baselines + dev report). Report path was given as OUTPUT_PATH (inside REPO by caller's choice).
- Scratch dir for all outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t046/`
- Result: every step exit 0. 0 failed, 0 flaky, 1 skipped (BETO_LONG AC-036 test, not run by CI). Verdict: **green** for everything executed. One caveat: the AC-036 dev evidence is older than three source edits (see Findings 1).
- Typecheck: pass · Lint: pass · Failures: none (no re-run needed, no classification needed)
- Coverage: not requested · Not run: BETO_LONG=1 av-sync (60 min fixture, about 11 min run), as instructed.

## Runs (all in the foreground, to file, sha256 first 16 chars)
| # | Command | rc | Counts | Output file | sha256 | Time |
|---|---|---|---|---|---|---|
| 1a | `npm run typecheck` | 0 | tsc node + web clean | `t046/typecheck.txt` | 19eb51a1dc1b7487 | n/a |
| 1b | `npm run lint` | 0 | clean | `t046/lint.txt` | 672a13c6cfa37005 | n/a |
| 2 | `npm run test:unit` run 1 | 0 | 136 files, 1144 passed, 0 failed | `t046/unit1.txt` | 870d075ffa68a844 | 13 s |
| 2 | run 2 | 0 | 136 files, 1144 passed | `t046/unit2.txt` | f9b3327ff2713189 | 12 s |
| 2 | run 3 | 0 | 136 files, 1144 passed | `t046/unit3.txt` | 924a56867f603a37 | 12 s |
| 3 | `npm run test:integration` | 0 | 21 files, 136 passed, 1 skipped (137) | `t046/integration.txt` | 231e758bbaa5b04e | 118 s |
| 4 | `npm run test:scripts` | 0 | 130 pass, 0 fail, 0 skipped | `t046/scripts.txt` | ef0e83d95ec74d9b | 4 s |
| 5 | `npm run e2e:locked` (whole suite) | 0 | 112 passed | `t046/e2e.txt` | 2185dd21b2299e5d | 162 s |
| 6a | `npm run perf:locked -- tests/perf/export-time.spec.ts` | 0 | 1 passed | `t046/perf-export-time.txt` | e52eede512664e65 | 62 s |
| 6b | `npm run perf:locked -- tests/perf/export-100-clips.spec.ts` | 0 | 1 passed | `t046/perf-export-100-clips.txt` | 8fa9365acdd3d4c3 | 65 s |
| 7 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed | `t046/perf-preview.txt` | 1c8a11697eaf3a09 | 84 s |
| 8 | `npm run gate:release` (last of the 8 steps) | 0 | `no test hooks in .../out` | `t046/gate.txt` | d4213ae0d58f4d15 | 1 s |

Extra runs for the name audit only (read-only reporters, no code touched): `vitest --project unit --reporter=json` (1144/1144, `t046/unit.json`), `vitest --project integration --reporter=json` through `run-awake.mjs` (136 passed, 1 skipped, `t046/integration.json`), `playwright test --list --project=e2e` (112 tests in 25 files, `t046/e2e-list.txt`).

Note on order: the gate ran before the extra read-only reporters. The reporters wrote nothing under `out/`.

### Perf numbers (printed by the tool)
- AC-030 `export-time`: 58.011 s, threshold 150 s, Apple M2, **load1 6.24** (uptime before the run: 9.44 / 5.08 / 2.88; after: 6.24). The machine was busier than in the dev run (4.49); result still 2.6x under the limit.
- S10 `export-100-clips`: 62.143 s for a 300 s timeline (limit 300 s), peak ffmpeg RSS 361 MB (limit 2 GB), 240 samples. Load before 6.24 (after 3.24); the spec does not print load1.
- P07 regression `preview-playback` (M2, loadAvg 1.6 at start): AC-015 fps 29.95 (limit 28.5), dropRatio 0.0011 (limit 0.05), decoder dropped 0; AC-016 50 seeks p50 28.3 ms, p95 32.1 ms (limit 200), max 87.2 ms. No regression.

## AC map (named passing tests; all from this session's runs)
| AC / item | Test (file) | Result |
|---|---|---|
| AC-012 trim head/tail exact | `test_export_trim_head15_tail10_first_last_frame_codes_exact` (integration/export/frame-accuracy.test.ts) | pass |
| AC-013 split consecutive | `test_export_split_at_playhead_codes_strictly_consecutive_no_dup_no_gap` (same) | pass |
| AC-014 ripple delete, no black frame | `test_export_ripple_delete_B_no_black_frame_between_A_and_C` (same) | pass |
| 1 µs off-grid | `test_export_clip_edges_1us_off_grid_codes_exact` (same) | pass |
| AC-029 3 presets h264+aac, size, CFR, mp4 | `test_export_three_presets_ffprobe_h264_aac_size_fps_cfr_mp4` x3 (1080p, 720p, vertical1080) (presets-quality.test.ts) | pass x3 |
| AC-031 high bitrate > low | `test_export_quality_high_avg_bitrate_gt_low` (same) | pass (QuickTime by hand stays in P14) |
| AC-030 5 min 1080p30 2 tracks ≤ 150 s | `test_perf_export_5min_1080p30_2tracks_le_150s` | pass, 58.0 s (project = 30+10 clips of the coded fixture, not the 5 min VFR file; dev ruling 15) |
| AC-032 progress ≥ 1/s, cancel ≤ 2 s, no part/segment files | `test_export_progress_ge_1_per_s_cancel_at_50pct_stops_le_2s_no_part_no_segment_files` (e2e/export/export.spec.ts, 10.1 s) + integration `test_exportSegments_cancel_in_segment2_no_seg_files_no_tmp_dir_no_part` | pass |
| AC-033 SIGKILL → FFMPEG_CRASHED, UI alive, project unchanged, re-export | `test_export_ffmpeg_sigkill_shows_FFMPEG_CRASHED_ui_responsive_project_unchanged_can_reexport` (e2e, 16.3 s) + `test_exportSegments_sigkill_in_segment2_FFMPEG_CRASHED_tmp_cleaned` | pass |
| AC-037 5 min VFR → CFR, ≤ 1 frame, 11 seams | `test_export_vfr_5min_av_offset_le_1_frame_output_cfr` (av-sync.test.ts) | pass |
| AC-036 60 min beepflash | `test_export_60min_beepflash_av_offset_le_1_frame` | **skipped** (`it.runIf(BETO_LONG==='1')`). Dev evidence: `p08-dev/long.out`, 2 passed, 669.49 s, started 17:50 on Nov 24. See Findings 1 |
| Seams (NFR-005/006) | `test_exportSegments_every_seam_frame_codes_consecutive_no_dup_no_drop`, `..._default_rule_60s_two_seams_codes_exact_1800_frames_cfr`, `..._sine_across_seams_no_click_no_gap`, `..._beepflash_30s_av_offset_le_1_frame_after_6_seams` (segment-seams.test.ts) | pass x4 |
| S-01 part-file safety, real ffmpeg | `test_exportStart_source_named_part_survives_a_successful_export_to_trip_mp4` x2 and `..._a_failed_export_to_trip_mp4` x2 (part-file-safety.test.ts; `trip.part.mp4` and `Trip.part.mp4`) + unit `export-part-path` (4), `export-service-temp-files` (5) | pass x4 + 9 unit |
| H-1 odd-gap frame accuracy | `test_export_odd_length_gaps_off_a_multiple_of_30_keep_every_code_exact` (frame-accuracy.test.ts) + unit `compile-export-frame-counts.test.ts` (2) | pass |
| M-2 segment-frame-count failure | `test_export_segment_shorter_than_planned_fails_with_segment_frame_count_and_leaves_nothing` (segment-frame-count.test.ts, real ffmpeg + ffprobe) + unit `run-job-steps-verify.test.ts` (13), `job-errors-segment-frame-count.test.ts` (1) | pass |
| D1 quit while exporting | `test_export_quit_during_export_continue_keeps_app_and_job` (e2e, 7.5 s) + unit `export-quit-guard.test.ts` (4 `test_exportQuitGuard_*`, incl. the "quit" choice) | pass. Only the unit test covers "cancel and quit" |
| S-03 / R-02 / S-04 / S-05 | `output-identity.test.ts` (9), `export-cache-clear.test.ts` (3, incl. R-02 `test_cacheClear_accepted_first_then_export_starts_during_clear_keeps_the_export_temp_dir`), `startup-sweep.spec.ts` (e2e) | pass |
| Payload rule (no stderr/paths) | `test_export_ffmpeg_failure_payload_has_reason_no_stderr_no_paths` (e2e) | pass |
| P08 gate greps | `rg setTimeout|setInterval src/main/export` rc=1 (empty); `rg -- -safe src/shared/export-compiler src/main/export` rc=1; `rg 'filter_complex_script|-/filter' src/main/export src/shared` rc=1; `@test-only-(begin|end)` = 2 lines; `job-runner.ts` = 190 lines | as required |

All of the AC in the request (012, 013, 014, 029, 030, 031, 032, 033, 037) have a passing, named test. AC-036 has dev evidence only.

## Test-quality audit (structural only; no mutation testing by me)
- Names: all 189 new unit names start with `test_<system>_<scenario>_<expected>`. 8 `it.each` names in `validate-filter-script.test.ts` carry the data row inside the name (for example `test_validateFilterScript_label_[a/b]null[o]_rejected`): pattern holds. All 5 new e2e and all new integration names follow the pattern.
- Can the new tests fail? Yes by structure: no `.skip/.only/.todo/fixme` in the P08 test dirs (the only conditional is the `runIf` for AC-036). Every P08 file has `expect`/`assert` calls (lowest counts: `startup-sweep.spec.ts` 2, `filter-policy.test.ts` 2, `segment-frame-count.test.ts` 4). The dev report shows RED-first for most steps and mutation checks for S-03, M-1, H-1 and the UI model; I did not repeat them. Not RED-first by the dev's own account: UI flow tests, 2 vacuous M-2 pass-through cases, e2e/perf specs.
- Duplicate titles: `part-file-safety.test.ts` uses `it.each(NAMES)` with a fixed title and no `%s`, so the same title appears twice for the success pair and for the failure pair (same defect as reviewer N-2, fixed only in `export-ui-flow-guards.test.ts`). A failure report would not say which case (`lower`/`upper`) broke.
- Baselines (`reports/test-name-baselines/unit-names-261124d.txt` 955, `e2e-names-261124d.txt` 107):
  - Unit: 955 baseline, 1144 now. **Removed: 0. Renamed: 0** (names compared as `file :: describe test`). Added: 189 (export-compiler 83, main/export 64, main/jobs 42).
  - E2E (line numbers stripped): 107 baseline, 112 now. **Removed: 0.** Added 5: the 4 in `export/export.spec.ts` and `export/startup-sweep.spec.ts`.
  - Renames by fix rounds 1/3 all happened inside P08-added tests, so the baseline (pre-P08) cannot show them. Seen in the code: `test_cacheClear_when_no_export_is_starting_leaves_export_tmp_to_the_startup_sweep` (was `..._empties_export_tmp`, round 3); the `export-ui-flow-guards` `it.each` titles (round 2, N-2); the round 1 `..._removes_a_stale_part_file...` test replaced by the 4 `export-service-temp-files` cases. Not verified by diff (no earlier names list for P08 tests).
  - A baseline test changed behaviour without a rename: `tests/unit/main/cache/cache-manager.test.ts` `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` now expects `freedBytes` 20 (was 21) and `leftover.part.mp4` kept (round 3, R-02). Its title still says "all scope removes everything", which is no longer true for export-tmp. The change matches the PM ruling in the dev report.

## Findings
1. **AC-036 evidence is stale (medium).** `p08-dev/long.out` finished at 18:01 (started 17:50). Source files edited after that: `compile-export.ts` 18:55, `export-limits.ts` 18:55, `export-service.ts` 18:59, `video-clip-chain.ts` 19:15 (the trim/fps chain), `export-publish.ts` 19:16, `run-job-steps.ts` 20:18 (frame-count probe after each segment). The 60 min fixture was also regenerated at 18:07 (`gen-long.out`). So the 60 min run did not exercise the final code. The same code path is covered by AC-037 (5 min VFR, 11 seams) and the seam tests, which passed today, but those are shorter. Not re-run, as instructed.
2. Duplicate `it.each` titles in `part-file-safety.test.ts` (low, above).
3. Orphan pids 90723 90737 90738 90739 90741 90745 90746 are still alive (owner's, `hang-silent` fake-ffmpeg from another session, started about 10 days ago). I did not touch them. Perf/e2e results were taken with them present; load1 6.24 at the AC-030 run came from the machine, not necessarily from them.
4. Integration output has no per-test names by default, so I used the JSON reporter for the AC map. Not a defect.
5. Spec-vs-code note: the phase file lists `tests/e2e/export/export.spec.ts` D1 test and `segment-cleanup` etc.; all exist and pass. `tests/e2e/export/startup-sweep.spec.ts` is outside the phase's owned list (dev ruling 1, still open for the owner).

## Unresolved questions
1. Should AC-036 be re-run with `BETO_LONG=1` on the final code (about 11 min, fixture already in `p08-dev/long-fixtures/`)?
   - Khuyến nghị: yes, once, before T-046 is marked DONE. It is the only AC whose proof predates fix rounds 1-3.
   - Hệ quả nếu chọn sai: a regression in the long-run seam logic (for example from the probe step or the trim chain) would reach P09/P14 unseen; cost of running is about 11 min of an exclusive machine.
   - Độ tin cậy: medium-high (the 5 min AC-037 test passes on the final code, so a regression is unlikely).
2. Fix the duplicate `it.each` titles in `part-file-safety.test.ts` (add `%s`)?
   - Khuyến nghị: yes, in the next fix round, together with any other change.
   - Hệ quả nếu chọn sai: a red run names two identical tests; the developer must open the file to see which folder case failed.
   - Độ tin cậy: high.
3. Rename the baseline test `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` to match its new behaviour (round 3)?
   - Khuyến nghị: accept for now; rename when P04 is next touched, then refresh the name baseline.
   - Hệ quả nếu chọn sai: a reader trusts the title and believes `clear all` empties export-tmp; the baseline diff will show a rename later.
   - Độ tin cậy: medium.
4. Should the baselines in `reports/test-name-baselines/` be refreshed to 1144 unit / 112 e2e now? (`t046/unit-names-now.txt` and `t046/e2e-now.txt` can serve as a source.)
   - Khuyến nghị: yes, after the owner accepts T-046, so P09 compares against the P08 state.
   - Hệ quả nếu chọn sai: P09 reviews 189 + 5 added names as noise, and a removed P08 test would not be detected.
   - Độ tin cậy: high.

## AC-036 re-run (2026-11-25)
- Command: `cd /Users/nguyenvanmanh/AI-Workspace/src/OnADate && BETO_LONG=1 BETO_LONG_FIXTURE_DIR=<scratchpad>/p08-dev/long-fixtures npm run test:integration -- tests/integration/export/av-sync.test.ts` (same as the dev's) · rc=0 · output `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t046/ac036-rerun.txt` · sha256 1c1d921e63b19e36 · wall 668 s (vitest: Start 18:58:30, Duration 667.50 s)
- Result: Test Files 1 passed (1) · Tests 2 passed (2) · 0 failed · 0 skipped · 0 flaky. The two tests in the file are `test_export_vfr_5min_av_offset_le_1_frame_output_cfr` (AC-037) and `test_export_60min_beepflash_av_offset_le_1_frame` (AC-036). The default reporter prints no per-test names; names come from `tests/integration/export/av-sync.test.ts` lines 26 and 40, and "2 passed" with 0 skipped shows the `runIf(BETO_LONG==='1')` test ran.
- Freshness: mtimes of the four edited files are all before this run: `compile-export.ts` Nov 24 18:55, `video-clip-chain.ts` Nov 24 19:15, `export-publish.ts` Nov 24 19:16, `run-job-steps.ts` Nov 24 20:18; the test file Nov 24 18:59. `find src -newermt "2026-11-25 18:58"` returned nothing, so no source was edited during the run. The Findings 1 staleness is closed for the code path. The fixture `beepflash-1080p30-60min.mp4` has mtime Nov 24 17:50 (the earlier report said it was regenerated 18:07; the file on disk says 17:50, not investigated).
- Load (`uptime`): before 18:58 load averages 4.51 6.15 5.70 (second sample 5.59 6.34 5.77); after, 19:09 6.64 3.75 4.28 and 21:06 2.01 1.59 1.44. Orphan pids 90723 90737 90738 90739 90741 90745 90746 not touched. The test passed under load 5-6.
- Gate: `npm run gate:release` after the run · rc=0 · output `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t046/gate-after-ac036.txt` · sha256 4e68b0aadcb1c24f · last line `no test hooks in /Users/nguyenvanmanh/AI-Workspace/src/OnADate/out`.
- Verdict for AC-036: **green** on the final code (single run, no re-run needed). Findings 1 resolved; Unresolved question 1 answered. Not run in this section: other suites (unchanged from above). Not classified new/pre-existing: no failures, RANGE none.
- Limit: one run; no timing-flakiness data beyond the dev's earlier 669.49 s run (same result, 2 passed).

## Baseline refresh (2026-11-26)
- Mode: audit (baseline refresh only; no suite run, no src/tests edits). Range: none.
- Freshness: `find src tests -newer <unit-names-now.txt>` and `-newer <e2e-now.txt>` (scratchpad t046/) both returned nothing, rc=0. Lists were not regenerated.
- Format: the 261124d e2e baseline keeps line numbers (`[e2e] › file:L:C › name`), unlike `e2e-now.txt` (stripped). The new e2e file was therefore built from `t046/e2e-list.txt` (`playwright --list` output of Nov 25 16:31, the `  [e2e] › ` lines, indent removed, `LC_ALL=C sort`), not copied from `e2e-now.txt`. Unit file is a copy of `unit-names-now.txt` (same `file :: describe test` format as 261124d, already sorted).
- Written (new, `cp -n`, rc=0 each; old baselines untouched), in `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/`:
  - `unit-names-261126.txt` · 1144 lines · sha256 06f3920fb03952ba
  - `e2e-names-261126.txt` · 112 lines · sha256 485eeda2e837a748
- Verify (`wc -l`, `LC_ALL=C comm` vs 261124d): unit removed 0, added 189; e2e removed 0 (raw, line numbers included) and 0 stripped, added 5 (the 4 in `export/export.spec.ts` + 1 in `export/startup-sweep.spec.ts`). Stripped version of the new e2e list is identical to `e2e-now.txt` (diff 0 lines).
- Note: the unit file has 3 names that appear twice (same file and describe, same test name), all among the 189 added, none in 261124d: `export-publish.test.ts` `test_finalizeExportOutput_link_not_supported_and_no_target_publishes_by_rename`; `export-service-temp-files.test.ts` `test_exportService_start_source_clip_named_like_the_part_survives_the_start`; `run-job-steps-verify.test.ts` `test_runJobSteps_unreadable_frame_count_fails_closed`. Line count 1144 counts them twice. Not investigated whether these are duplicate test cases or a reporter artifact (same name in two `describe` nesting levels collapsing to one label).
- Unresolved question: are the 3 duplicate unit names a real duplicate-name smell? Khuyến nghị: ask the dev to check them with `vitest --reporter=json` ancestor titles; no action for the baseline, counts stay 1144. Hệ quả nếu chọn sai: a later "removed/renamed" comparison by name could miss losing one of two same-named tests. Độ tin cậy: medium.
