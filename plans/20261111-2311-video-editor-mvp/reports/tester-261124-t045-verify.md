## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: lint, typecheck, unit x3, e2e preview x3, e2e full x1, perf preview x3, gate:release · Range: none (no git; baseline = tester-261124-t041-final-verify.md + name lists 261124c)
- Raw outputs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t045-verify/ (lint.txt, typecheck.txt, unit-1..3.txt, unit.json, e2e-preview-1..3.txt, e2e-full.txt, perf-1..3.txt, gate.txt)
- Typecheck: pass (rc=0) · Lint: pass (rc=0)
- Result: unit 955/955 x3, e2e preview 14/14 x3, e2e full 107/107, perf 2/2 x3, gate:release rc=0 · 0 failed, 0 skipped, 0 flaky · Verdict: **GREEN**
- Failures: none
- Not run: integration project (`vitest --project integration`) and golden specs; not requested.
- Coverage: not requested

## Commands, rc, counts
| # | Command | rc | Result | sha256 (16) |
|---|---|---|---|---|
| 1a | `npm run lint` | 0 | clean | 672a13c6cfa37005 |
| 1b | `npm run typecheck` | 0 | clean | 19eb51a1dc1b7487 |
| 2.1 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=<scratch>/unit.json` | 0 | 111 files, 955/955, 12.19 s | cecfe0e8d84023d9 |
| 2.2 | `npm run test:unit` | 0 | 111 files, 955/955, 12.71 s | b1744e3bb6b6f024 |
| 2.3 | `npm run test:unit` | 0 | 111 files, 955/955, 12.36 s | 03a51ca1f76a6803 |
| 3a.1-3 | `npm run e2e:locked -- tests/e2e/preview` | 0,0,0 | 14 passed each (31.8 / 31.1 / 31.2 s) | b58dce7eb4475a23 / 6a64922b2ccc9baf / 2898c86b3b0051b7 |
| 3b | `npm run e2e:locked` | 0 | 107 passed (2.0 m) | 242cb6e286f388aa |
| 4.1-3 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0,0,0 | 2 passed each (1.4 m) | 82f3b37845267625 / f15d7376e85e72f4 / 71501949df48df06 |
| 5 | `npm run gate:release` | 0 | electron-vite build ok, `no test hooks in .../out` | 7bd47f1b3cab7a40 |

Unit used a json reporter into the scratchpad on run 1 only (not `.vitest/`); 0 `FAIL`/`AssertionError` hits in the three unit outputs.

## Perf AC-015 / AC-016 (M2 16 GB, 8 cores; not the M1 8 GB AC machine)
| Run | fps | presented | dropped | drop % | decoder presented/dropped | tracks[] (presented/dropped, vsSlots, droppedRatio) | minTrackPresented | worstVsSlots | worstDroppedRatio | AC-016 p50 / p95 / max (ms) | loadAvg at AC-015 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 29.969 | 1798 | 1 | 0.056% | 3602 / 0 | [1801/0, 1.00111, 0], [1801/0, 1.00111, 0] | 1801 | 0.00111 | 0 | 15.7 / 32.0 / 86.1 | 3.99 5.13 4.05 |
| 2 | 29.936 | 1796 | 3 | 0.167% | 3604 / 4 | [1802/2, 1.00167, 0.00111], [1802/2, 1.00167, 0.00111] | 1802 | 0.00167 | 0.00111 | 15.5 / 32.1 / 96.9 | 4.43 5.07 4.14 |
| 3 | 29.919 | 1795 | 4 | 0.222% | 3602 / 6 | [1801/3, 1.00111, 0.00167], [1801/3, 1.00111, 0.00167] | 1801 | 0.00111 | 0.00167 | 15.2 / 32.0 / 95.4 | 3.78 4.71 4.08 |

Thresholds: fps >= 28.5, drop <= 5%, AC-016 p95 <= 200 ms. Met in 3/3 runs. The new spec asserts (worst track presented/slots >= 0.95, worst |track/slots - 1| <= 5%, worst decoder dropped ratio <= 5%) passed 3/3.

Comparison with 2026-11-20 (tester-261120-final-p06-p07-t032.md, same M2):
- fps 29.95-29.97 then, 29.92-29.97 now: within 0.05 fps.
- Slot drop % 0.056 / 0.056 / 0.111 then; 0.056 / 0.167 / 0.222 now. Higher in runs 2 and 3 (by 1-2 slots out of ~1800), still ~20x under the 5% limit. Evidence is limited: 3 runs each, loadAvg was 3.8-4.4 now vs 2.2-2.7 then (the machine was busier, and an unrelated Chrome helper started 26 min before this session). I cannot attribute the rise to the counter change or to load; it is not shown to be a regression.
- Both tracks show identical presented/dropped numbers in all three runs. So at the measured scale the old average did not hide an asymmetric stall: no track-level stall seen.
- AC-016 p95 32.0 / 32.1 / 32.0 ms vs ~32 ms then (31.9-32.7): unchanged.
- These numbers do not close AC-015/AC-016 (M1 8 GB machine, ADR-001 condition 6, P14).

## Name diff (no `--list`; unit from json reporter passed-only `file :: fullName`, e2e from `✓` lines of the full e2e:locked output, duration stripped, both `LC_ALL=C sort`)
- Written: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261124d.txt (955) and .../e2e-names-261124d.txt (107).
- E2E 261124c vs d: identical (`diff` empty), 107 = 107.
- Unit 937 (c) to 955 (d): +19 added, -1 removed (rename), net +18.
  - Removed/renamed (1): `gl-compositor.test.ts :: glCompositor test_glCompositor_render_reports_the_content_time_of_each_uploaded_layer_only` is now `..._render_reports_clip_id_and_content_time_of_each_uploaded_layer_only`. Justified by the dev report: `GlLayer.clipId` added and `RenderResult.fresh` (`{clipId, contentUs}`) replaces `contentUs`; same behaviour, name extended.
  - Added, decoder-counts.test.ts (3): `test_decoderCounts_byClip_keeps_each_clip_apart_so_a_stalled_track_is_not_averaged_away`, `test_decoderCounts_byClip_survives_the_clip_losing_its_element`, `test_engineDebug_snapshot_exposes_the_decoder_frames_of_every_clip`.
  - Added, frame-renderer.test.ts (7, new file per dev): `gap_with_no_clip_wanted_has_an_empty_wanted_list`, `lost_context_still_reports_the_wanted_clip`, `stats_fed_with_a_real_gap_report_no_drops`, `stats_fed_with_a_wanted_clip_that_has_no_element_report_the_slots_as_dropped`, `uploaded_layer_is_reported_fresh_under_its_clip_id`, `wanted_clip_whose_element_has_no_data_is_still_wanted`, `wanted_clip_without_an_element_is_still_wanted`.
  - Added, frame-stats.test.ts (5): `a_failed_frame_in_a_gap_still_counts_as_dropped`, `a_layer_that_is_wanted_only_in_some_slots_is_judged_only_there`, `frames_exactly_on_slot_edges_for_10s_report_no_drops` (M-3), `one_of_two_tracks_stalled_for_four_frames_counts_four_dropped`, `one_track_stalled_for_the_whole_run_reports_every_slot_dropped`.
  - Added, playback-controller-stats.test.ts (3, new file per dev): `a_draw_that_rejects_is_counted_as_dropped_even_over_a_gap`, `nothing_wanted_is_a_gap_and_drops_nothing`, `wanted_clip_that_never_delivers_a_frame_is_counted_as_dropped`.
  - Dev report listed 955 passed; matches. No test lost a guard by this diff (no other removals).

## Environment
- Processes: pids 90723 90737 90738 90739 90741 90745 90746 still present, untouched. No new electron/playwright/vitest/fake-ffmpeg leftover after the runs. One Chrome helper (pid 78958, started ~26 min before the end of the session, i.e. before my runs) is the user's browser, not from these tests.
- `gate:release` leaves `out/` as a clean release build (no test hooks); e2e:locked/perf:locked rebuild their own, so run order mattered only in that gate ran last as requested.
- No `rm`, no git, no source/test edits. Only writes: scratch dir, the two name files, this report.

## Unresolved questions
1. Should the drop % rise in perf runs 2-3 (0.17%, 0.22% vs 0.06-0.11%) be investigated before the M1 run (T-025)?
   - Khuyến nghị: no; take the M1 numbers first, they come with `decoder.tracks[]`. If M1 drop % is above ~1% or the tracks diverge, then debug.
   - Hệ quả nếu chọn sai: a wasted debugging pass on load noise, or a missed edge-of-clip false-drop pattern (dev report risk: non-grid `sourceIn`, perf scene uses `sourceIn = 0`).
   - Độ tin cậy: trung bình (3 runs, load differs from the 11-20 sample).
2. Should one more perf batch run on an idle M2 to separate load from the counter change?
   - Khuyến nghị: optional; only if the PM wants a clean before/after pair.
   - Hệ quả nếu chọn sai: a before/after claim stays unsupported either way; AC verdict is not affected since it is decided on M1.
   - Độ tin cậy: cao.
