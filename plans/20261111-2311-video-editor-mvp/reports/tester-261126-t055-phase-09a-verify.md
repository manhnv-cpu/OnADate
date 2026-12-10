## Summary
- Mode: run (+ baseline refresh) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (CI order) + perf x2 + gate · Range: none (no git). Changed files = 29 under src/ tests/ docs/ newer than 2026-11-26 21:30 (list: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055/changed.txt). `engine-debug.ts` is not in the list (dev's out-of-OWNED proposal not applied).
- WS note: the repo has no `.claude/`; WS resolved to /Users/nguyenvanmanh/AI-Workspace. Report path given by caller.
- Typecheck: pass (0 errors) · Lint: pass
- Result: unit 1183 passed, 0 failed, 0 skipped · integration 139 passed, 1 skipped, 0 failed · scripts 130 passed · e2e 114 passed, 0 failed, 0 flaky, 0 skipped · perf 3 passed · gate pass · Verdict: **green**
- Failures: none; nothing to classify new vs pre-existing. Previous green run (261126-t050-t053): unit 1145, integration 136 + 1 skip, e2e 112. Deltas: unit +38, integration +3, e2e +2, all traced to the still-frame tests below.
- Not run: golden (step 11: no `tests/golden/**`, per caller), M1 8 GB numbers (per caller). Skipped integration test is `test_export_60min_beepflash_av_offset_le_1_frame` (BETO_LONG gate, same skip as before).
- Coverage: not requested
- Output dir (all files below): /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055/

## Commands (all run with `caffeinate -i`, cwd = repo, one run each, no re-runs)
| # | Command | rc | Result | Output | sha256 (16) | s |
|---|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | tsc node + web, no output | typecheck.txt | 19eb51a1dc1b7487 | - |
| 2 | `npm run lint` | 0 | eslint, no output | lint.txt | 672a13c6cfa37005 | - |
| 3 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=<dir>/unit.json` | 0 | Test Files 140 passed; Tests 1183 passed | unit.txt | 4abf3ba9a7d42908 | 13 |
| 4 | `npm run test:integration -- --reporter=default --reporter=json --outputFile.json=<dir>/integration.json` | 0 | Test Files 22 passed; Tests 139 passed, 1 skipped (140) | integration.txt | bf94ad8234be90ae | 120 |
| 5 | `npm run test:scripts` | 0 | tests 130, pass 130, fail 0, skipped 0 | scripts.txt | 15d601189cf121eb | 3 |
| 6 | `npm run e2e:locked` | 0 | 114 passed (3.0m) | e2e-full.txt | 80b9c09306af28e5 | 181 |
| 7 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed | perf-preview.txt | 677c90f0e08af20f | 87 |
| 8 | `npm run perf:locked -- tests/perf/export-time.spec.ts` | 0 | 1 passed | perf-export.txt | 67e6fa70c931d989 | 60 |
| 9 | `npm run gate:release` (last, after perf) | 0 | last line `no test hooks in /Users/nguyenvanmanh/AI-Workspace/src/OnADate/out` | gate.txt | a1d2e73593cda80d | - |
| 10 | `npx playwright test --list --project=e2e` (names) | 0 | Total: 114 tests in 26 files | e2e-list.txt | not computed | - |

The extra vitest reporter flags only add JSON for names.

## Phase-09a Success Criteria mapping
| Criterion | Evidence this session | Status |
|---|---|---|
| S-1 graph export unchanged | unit `test_exportCompiler_two_track_segment_graph_unchanged_by_refactor` exists and passes in the 1183 run (rg: test present; unit.json status passed). I did not run it against the pre-refactor source (no edits/no git), so "was PASS before" is the dev's claim | met (post-state) |
| S-2 still = export frame | integration `test_stillFrame_1080p_h264_frame_codes_equal_export_20_of_20` + `..._4k_hevc_vfr_frame_codes_equal_export_and_ssim_ge_095` pass; control `test_stillFrame_one_frame_later_..._next_frame_code` passes; e2e `test_preview_capture_1080p_of_4k_clip_shows_target_frame_code_from_still` passes (e2e-full.txt line 66) | met |
| S-3 SSIM >= 0.95, no Electron | integration rc 0. `STILL_TIMINGS` 1080p H.264: ssimMin 0.99147, mean 0.99245; 4K HEVC VFR: ssimMin 0.988917, mean 0.99180 (integration.txt lines 29, 80) | met |
| NFR-004 baseline 1080p >= 0.95 | golden not run (step 11, out of scope, no `tests/golden`) | not verified |
| AC-015/016 no regression (M2) | see perf table; rc 0, numbers below | met on M2 |
| No hook leak, children die on quit | `gate:release` rc 0 (`no test hooks`); `quit-kills-children.spec.ts` `test_jobs_real_quit_leaves_no_ffmpeg_child_process_alive` passes (e2e-full.txt line 49). That spec covers the job-runner shim only, not a live still decode (dev's own note, confirmed by reading the dev report, not by a test) | met, with the limit |

Phase step 12 list (lint, typecheck, unit, integration, gate:release rc 0): all rc 0 here too, with integration run in full.

## Perf (M2 Apple, load avg 4.2-7.7 at run time because other agents were running; dev's runs were at ~3.3)
| Metric | P07 | Dev 09a (self-reported) | This run | Flag |
|---|---|---|---|---|
| AC-015 fps | 29.95 | 29.94 | 29.92 (presented 1795, dropped 4, ratio 0.0022; threshold fps 28.5, drop 0.05) | no |
| AC-016 seek p95 | 32 ms | 31.9 / 32.1 | 31.6 ms (p50 29.6, max 96.9, 50 seeks; spec threshold 200) | p95 well below 64; no |
| Export 5 min 1080p30 2 tracks | 58.0 s | n/a | 58.13 s (threshold 150) | no |

Observation: seek p50 29.6 ms vs the dev's 16.6-17.3 ms; p95 equal. Suspicion only: machine load (7.7 at the start of the perf run). Max 96.9 ms vs dev's 79-86 ms; also under load. No threshold crossed.

Still latency from the integration run (this run, load from parallel reviewers; dev's quiet numbers: 1080p p50 30.1/p95 33.5, 4K p50 97.5/p95 117.7):
- 1080p H.264: p50 38 ms, p95 50.7, max 81.3
- 4K HEVC VFR: p50 130.9, p95 219.2, max 220 (all far under the 5 s per-frame assertion and the 2 s `-hwaccel` trigger)

## Baselines (written with `cp -n`; older files untouched)
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261126c.txt · 1183 lines · sha256 c6a5157c39828ee2
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/e2e-names-261126c.txt · 114 lines · sha256 b37e3ad334a493a5
- Format as 261126b: unit `file :: ancestor titles test title` from the vitest JSON (`names.py` copy in the output dir), `LC_ALL=C` sorted; e2e = `playwright --list` lines, indent removed, line numbers kept, `LC_ALL=C` sorted. `sort -c` passes on the unit file.

### Diff 261126b -> 261126c (multiset-aware `comm`)
- Unit: removed 1, added 39, net +38 = 1183.
  - Removed: `tests/unit/shared/ipc-contract.test.ts :: ipcContract test_ipcContract_version_is_2_and_doc_states_the_same_version`. Intentional rename: replaced by `test_ipcContract_version_3_lists_media_stillFrame` (present in the added list). Matches the dev's ruling. **No other removal.**
  - Added by file: still-frame-service 10, still-frames 7, frame-renderer 7, still-frame-pass 6, run-process 3, gl-compositor 2, clip-source-chain 2, ipc-contract 2 (one is the replacement). 39 total.
- E2E: removed 0, added 2: `still-frame.spec.ts:32` `test_preview_capture_1080p_of_4k_clip_shows_target_frame_code_from_still`, `still-frame.spec.ts:46` `test_preview_pause_on_4k_clip_fetches_a_still_after_the_debounce_and_play_fetches_none`. No existing line number moved.
- Integration (no baseline file): 3 new in `tests/integration/media/still-frame.test.ts` (the two phase-named plus the control test), all passed.
- Duplicates (`uniq -d`): unit 0, e2e 0.
- Naming deviation, not a loss: phase step 5 names `test_stillFrame_odd_or_oversized_size_returns_validation_error`; the test is an `it.each` and runs as `..._size_1080_...`, `_1919_`, `_1920_`, `_3840_` `_returns_validation_error`. The exact phase name does not appear in tests/ (rg). The other 26 phase-named tests exist verbatim.
- Extra tests beyond the phase list (e.g. `test_stillFrame_more_bytes_than_the_frame_returns_ffmpeg_exit_nonzero_not_cancelled`, a third `run-process` test) are additions only.

## Limits
- One run per suite; no flakiness data. Perf numbers taken while other agents loaded the M2.
- Structural claim "RED before GREEN" per step is the dev's; not re-verified (no edits allowed).
- No test kills a live still decode at quit (dev's gap, unchanged).
- `gate:release` ran last and left `out/` as a release build (no test hooks); the next e2e/perf run rebuilds it.
- A test name in unit-names contains the literal `secret.mp4` as a fixture string (`io-errors-errno-shape.test.ts`); not a secret. No secret values seen in outputs.

## Unresolved questions
1. Should the exact phase-named `test_stillFrame_odd_or_oversized_size_returns_validation_error` be restored as a single or parent title, or is the parametrised form accepted?
   - Khuyến nghị: accept the `it.each` titles; coverage is 4 sizes, stronger than one name.
   - Hệ quả nếu chọn sai: a tool or checklist that greps the exact phase name finds nothing (cosmetic).
   - Độ tin cậy: cao.
2. Seek p50 was 29.6 ms here vs 17 ms in the dev's runs. Re-measure on a quiet machine before closing T-055?
   - Khuyến nghị: no; p95 31.6 ms matches P07 (32) and the 64 ms flag is not near. Fold into the M1 session (T-025).
   - Hệ quả nếu chọn sai: a small p50 regression from the still path could go unnoticed until M1.
   - Độ tin cậy: trung bình (load is my suspicion, not measured).
