## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (T-030/P06, T-031/P07 after fix round 3, T-032) · Range: none (no git) → every failure is `unclassified`
- Logs (L): /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/tester-final-261120/ ; later healthy-environment runs in L/healthy/
- Typecheck: pass (rc=0) · Lint: pass (rc=0, no warnings printed)
- Result (final, healthy environment): unit 915/915, integration 81/81 (second run; first run 79 passed, 2 flaky), scripts 121/121, e2e full 107/107 x2, relink+preview x5 90/90, perf 3/3 runs green · skipped 0 · flaky 2 (integration, first run only)
- Verdict: **red** by the rule (flaky counts, both unclassified). No failure is attributable to the code under test. All e2e/perf failures came from a machine fault that cleared, see Findings 1 and 2.

## Commands, rc, counts

| # | Command | rc | Result | Log (L/…) | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run lint` | 0 | clean | lint.txt | 672a13c6cfa37005 |
| 1 | `npm run typecheck` | 0 | clean | typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run test:unit -- --reporter=json` (vitest writes `.vitest/json/output.json`; copied) | 0 | 915 passed, 0 failed, 0 pending, 271 suites | unit-names.json, names-unit-final.txt | 4c0152c8fab9d1a0 / 801ff13b5984f981 |
| 3 | `npm run test:integration` (run 1) | 1 | 79 passed, 2 failed (`jobs did not finish in time`, 490 s each), 520.8 s | integration.txt | 154e639ca7d3b40f |
| 3r | same 2 tests alone by name (rule 4) | 0 | relink 1 passed (4.4 s); import 1 passed (5.1 s) | integration-rerun-relink.txt, integration-rerun-import.txt | ed934c4f226e0db0 / 56ef74ef5570eeaf |
| 3x | `npm run test:integration` full (extra run) | 0 | 10 files, 81 passed, 40.3 s | integration-full2.txt | 21e88f41b3bd710a |
| 3 | `npm run test:scripts` | 0 | 121 pass, 0 fail, 0 skipped | scripts.txt | 81ff852fbded3627 |
| 4a | `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked`, run 1 | 1 | 103 passed, 4 failed (see Finding 2) | e2e-full-1.txt | af3ba900306fd6ab |
| 4a | run 2 | 1 | 102 passed, 5 failed (same 4 + scrub test, `page closed`; 14.9 min wall, host slept) | e2e-full-2.txt | 2e022dfc6a19ceb0 |
| 4b | the 2 failing files re-run (rule 4) | 1 | same 4 failed, 4 passed | e2e-rerun-failed-files.txt | ea50a48463c0c5f3 |
| 5a | `…e2e:locked -- tests/e2e/relink tests/e2e/preview --repeat-each=5` (faulty env) | 1 | 75 passed, 15 failed (3 transport tests x5) | e2e-x5.txt | 6d5d9e87b828bde7 |
| 6a | `…perf:locked -- tests/perf/preview-playback.spec.ts` x3 (faulty env) | 1,1,1 | AC-015 test timed out 120 s each time (no fps); AC-016 passed | perf-1..3.txt | 3b3ede4e38901deb / 1f0d1c9075f82c91 / 53c8d42d0e3013be |
| 4h | e2e full re-run after the fault cleared, run 1 | 0 | 107 passed (2.1 m) | healthy/e2e-full-1.txt | 64504cb2f78b8a09 |
| 4h | run 2 | 0 | 107 passed (2.1 m); names identical to run 1 | healthy/e2e-full-2.txt | 5ef9529ebae0229b |
| 5h | relink+preview `--repeat-each=5` | 0 | 90 passed (3.6 m; preview 14x5=70 + relink 4x5=20) | healthy/e2e-x5.txt | 9725ba38c5207bf6 |
| 6h | perf:locked x3 | 0,0,0 | see table below | healthy/perf-1..3.txt | 8969a57586ce7db8 / 731b13e89d33f12e / 77d027f63017b177 |
| 7 | `npm run gate:release` (last) | 0 | build ok, `no test hooks in …/out` | healthy/gate-release.txt | a0fd42f2e330c593 |

From 4a on I wrapped the runs in `caffeinate -dis` because the host slept during run 2. That prefix is not part of the project command. It changes nothing in the repo.

## Perf AC-015 / AC-016 (M2, 8 cores, informational), healthy runs

| Run | fps | slots presented / dropped | dropRatio | decoder presented / dropped | AC-016 p50 / p95 / max (ms) | loadavg before (1/5/15) |
|---|---|---|---|---|---|---|
| 1 | 29.972 | 1798 / 1 | 0.056% | 3609 / 0 | 30.1 / 32.1 / 82.2 | 1.36 2.34 2.84 |
| 2 | 29.969 | 1798 / 1 | 0.056% | 3607 / 1 | 29.9 / 31.9 / 87.5 | 2.67 2.50 2.85 |
| 3 | 29.953 | 1797 / 2 | 0.111% | 3602 / 3 | 30.0 / 32.7 / 91.2 | 2.15 2.39 2.78 |

Thresholds: fps >= 28.5, dropRatio <= 5%, AC-016 p95 <= 200 ms. All met in 3/3 runs. loadavg in the PERF_JSON lines was 2.2 to 2.7. Baseline (rerun2) failed AC-015 on some runs at 22.5 to 25.4 fps. In these 3 runs the frame-counter fix (round 3) holds. M2 numbers only; they do not close AC-015/AC-016 (ADR-001 condition 6, P14).
During the faulty-environment runs AC-016 p95 was 32.0 to 32.1 ms (3/3); AC-015 never completed (playhead stuck).

## Name diffs vs baseline
- Unit: baseline names-unit-now.txt (902) vs now (915). Removed/renamed: 1 — `tests/unit/renderer/preview/frame-stats.test.ts :: frameStats test_frameStats_a_slot_without_new_content_counts_as_dropped` (no same-name test remains; the file now has `…_ticks_without_content_are_not_presented_frames` and `…_real_gap_of_missing_frames_still_counts_as_dropped`, likely its replacement; the dev's intent is not verified). Added 15:
  - decoder-counts.test.ts: `element_without_a_frame_callback_counts_nothing`, `totals_survive_an_element_moving_to_the_next_clip`
  - frame-stats.test.ts: `fresh_frames_at_slot_edge_with_quantised_audio_clock_reports_no_drops`, `gap_with_nothing_on_screen_is_idle_not_dropped`, `phase_of_the_video_against_the_slot_grid_does_not_matter`, `real_gap_is_counted_for_every_start_phase`, `real_gap_of_missing_frames_still_counts_as_dropped`, `ticks_without_content_are_not_presented_frames`
  - gl-compositor.test.ts: `render_reports_the_content_time_of_each_uploaded_layer_only`
  - layers.test.ts: `contentTimelineUs_before_any_presented_frame_uses_the_fallback`, `contentTimelineUs_maps_the_presented_mediaTime_to_the_timeline`
  - playback-controller.test.ts: `stats_count_the_content_time_of_each_drawn_frame_not_the_clock_reading`
  - video-pool.test.ts: `entry_has_no_mediaTime_before_the_first_presented_frame`, `entry_keeps_the_mediaTime_of_the_last_presented_frame_until_released`
  - Net 902 - 1 + 14 = 915 (the list above has 14 added lines plus the one removed; the diff printed 14 added).
- E2E: names NOT diffable against the baseline. The baseline scratchpad dir (tester-rerun2-261117/, including names-e2e-now.txt) was emptied by a scratchpad cleanup before this run. Count only: 107 vs 107. Names from the two healthy runs are identical (L/healthy/names-e2e-run1.txt, run2.txt, 107 lines each) and are the new baseline.

## Failures and findings

1. **Integration, first run only (flaky, unclassified)**
   - `tests/integration/relink/relink.test.ts > test_relink_project_5_assets_moved_folder_all_relinked_no_missing` and `tests/integration/media/import.test.ts > mediaImport derived files > test_mediaImport_4k_hevc_vfr_proxy_is_cfr_at_project_fps`.
   - Message: `Error: jobs did not finish in time` at `tests/integration/media/media-harness.ts:60` (idle() deadline), 490 s each. The run took 520 s against 40 s normally.
   - Both passed alone (4 to 5 s) and in a full re-run (81/81, 40.3 s).
   - Suspicion: the host went to sleep during that run (the clock jumped hours across later runs, `pmset` shows sleep prevented only by dasd). Not proven for this run. A real hang of a derived job in the job runner is not excluded.
2. **E2E and perf failures while the audio and camera devices were unavailable (environment suspected, reproduced 6 times, then gone)**
   - Failing every time (e2e-full-1, -2, rerun, x5 x5): `transport.spec.ts:37` play_button_advances_playhead (playhead 0, expected > 900000), `:84` play_to_the_end (isPlaying stays true), `:95` pool_stays_within_two_elements (playhead 0, expected > 3300000). Also the AC-015 perf test (timeout 120 s). `:121` scrub failed once with `mouse.move: Target page … has been closed`, after the host slept.
   - `tests/e2e/security/permissions-denied.spec.ts:26`: `media` was `NotFoundError`, expected `NotAllowedError`.
   - Evidence: my probe (L/probe/main.js, run through the repo's Electron, outputs out2.txt and out3.txt) at the time of the faults printed `AudioContext.state=running` but `currentTime` frozen (0.0053 s at t=0.5 s and at t=1.5 s) and no `videoinput` in `enumerateDevices`. The playhead is driven by the audio clock, so playhead 0 follows. Chromium returns NotFoundError when no camera exists for `{audio, video}` before the permission handler matters. After the fault cleared the same probe showed a running clock (0.44 to 1.63 s) and a `videoinput`. e2e 107/107 x2, x5 90/90 and perf 3/3 then passed with no code change in between.
   - Not proven: what caused the fault (host sleep/wake, coreaudiod state, camera in clamshell/other app). Not a fix-round-3 regression on this evidence, but I did not reproduce it on the old code.
   - Residual test fragility: two e2e specs and the AC-015 perf test need a live audio output clock, and `permissions-denied` also needs a camera. They fail with misleading messages when the host has none.
3. `job-runner.test.ts > …cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted`: passed in the unit run (915/915). No re-run needed.
4. Leftover `fake-ffmpeg.mjs --mode=hang-silent` processes (9, started Sat 6 PM) from an earlier session's scratchpad (`…/2dd55e4c-…/scratchpad/rr1/…`) still run on the host. Not mine, not killed. They did not stop the integration re-runs from passing. Probably left by an earlier unit run that did not clean up.
5. vitest `--reporter=json` writes `.vitest/json/output.json` inside the repo (config-driven). I copied it to L/unit-names.json. The file is in the repo tree, not in git (no git here).

## Not run
- Coverage: not requested. No `RANGE`/git, so no new vs pre-existing classification (all `unclassified`).

## Unresolved questions
1. Should the final verdict count the first-run integration hang as blocking, given 2 re-runs green and a likely host-sleep cause?
   - Khuyến nghị: treat as non-blocking for delivery, but have the dev or debugger look at `media-harness.ts idle()` (a 490 s wait hides a hang; a shorter bound plus a message naming the stuck job would make the cause visible).
   - Hệ quả nếu chọn sai: if it is a real intermittent job-runner hang, it could surface in CI or for users on import/relink; if it is only host sleep, a bound change costs little.
   - Độ tin cậy: medium (cause not proven).
2. Do the audio-clock and camera dependencies of the transport e2e, `permissions-denied` and the AC-015 perf test need a guard (precondition check giving a clear "no audio/camera device" skip or fail message)?
   - Khuyến nghị: yes, a precondition assertion in the shared launch helper that reports the device state, because the current messages (`playhead 0`, `NotFoundError`) point at the product.
   - Hệ quả nếu chọn sai: the next fault of this kind sends a debugger after a non-bug (6 failing runs in this session looked like a P07 regression).
   - Độ tin cậy: high that the dependency exists; medium on the exact trigger.
3. Was the replaced unit test `test_frameStats_a_slot_without_new_content_counts_as_dropped` removed on purpose?
   - Khuyến nghị: confirm with the developer (fix round 3 changed the slot semantics; `…real_gap_of_missing_frames_still_counts_as_dropped` looks like the successor).
   - Hệ quả nếu chọn sai: a dropped-frame behaviour could lose its guard.
   - Độ tin cậy: medium.
4. Do the baseline logs need to survive the scratchpad cleanup (e2e names were lost)?
   - Khuyến nghị: keep `L/healthy/names-e2e-run1.txt` and `L/names-unit-final.txt` (or copy them into the plan dir) as the next baseline.
   - Hệ quả nếu chọn sai: the next run again cannot diff e2e names.
   - Độ tin cậy: high.
