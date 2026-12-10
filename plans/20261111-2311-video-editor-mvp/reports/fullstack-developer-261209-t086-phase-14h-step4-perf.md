## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t086-phase-14h-step4-perf.md
- Phase: phase-14h step 4 (T-086) · Plan: plans/20261111-2311-video-editor-mvp · Status: partial (3 specs done and green; AC-008 and AC-010 timing specs skipped, see below)
- Tasks: 3 text overlays in AC-015 spec: done · 10 texts + 50 cues in AC-030 spec: done · `test_perf_project_open_200clips_60min_ready_le_3s`: done · `npm run perf:locked` whole suite: done (9 passed, 2 skipped)
- Files changed (all within OWNED: yes, test-only, no production code, no helper added):
  - tests/perf/preview-playback.spec.ts (144 lines)
  - tests/perf/export-time.spec.ts (50 lines)
  - tests/perf/project-scale.spec.ts (169 lines)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run perf:locked` exit 0, 9 passed, 2 skipped, 0 failed (4.7 min)
  - Re-run after the last tidy edit: typecheck 0, lint 0, `perf:locked -- tests/perf/project-scale.spec.ts` 3 passed.
- Not run: media-derived AC-008 + AC-010 timing (skipped by the spec, `BETO_REAL_MEDIA_DIR` unset in this shell). Other agents' specs not touched.
- RED evidence: the open spec is new test-only code with no production change, so there is no "failing before impl". Mutation check instead: adding a clip id that never exists to the drawn-set made the test fail with `Error: the timeline never finished drawing` (rc 1, 20 s give-up per sample). Mutation reverted from a saved copy; `rg no-such-clip tests/perf` finds nothing.
- Contract: none added. Uses existing `makeTextOverlay`, `makeCue`, `makeTrack('text'|'subtitle')`, `fixturePath`, `stubDialog`.
- Rulings: see below.
- Needs outside OWNED: none
- Unblocks: 14h step 5 and the AC coverage rows for AC-015, AC-016, AC-030, AC-040
- Deferred / known gaps: AC-008 and AC-010 not re-measured (skip); load average was high (see Machine)

## Machine
- `sysctl`: `machdep.cpu.brand_string` = Apple M2, `hw.memsize` = 17179869184 (16 GB); `sw_vers`: macOS 15.7.4 (24G517); 8 cores per the spec's own `machine()` output.
- This IS the reference machine (Apple M2 16 GB, macOS 15.7.4). Numbers are not labelled "not the reference machine".
- Caveat: load average was 4.6 to 5.1 (8 cores) during the preview and export tests, so something else was running. Results passed anyway; treat the margins as pessimistic, not optimistic.

## Results: `npm run perf:locked` (log: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t086/full.log)
| Test | AC | Measured | Threshold | Result |
|---|---|---|---|---|
| test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct (now with 3 text overlays) | AC-015 | fps 29.94; 1796 presented, 3 dropped = 0.17 %; decoder per track dropped 0.11 % and 0.11 %; worst track presented 1801 of 1796 slots | fps >= 28.5, drop <= 5 % | PASS |
| test_perf_preview_50_random_seeks_p95_le_200ms | AC-016 | p95 32.1 ms, p50 26.4 ms, max 104.7 ms | p95 <= 200 ms | PASS |
| test_perf_export_5min_1080p30_2tracks_le_150s (now with 10 texts + 50 cues) | AC-030 | 58.7 s | <= 150 s | PASS |
| test_perf_export_100clips_peak_ffmpeg_rss_le_2GB_time_le_1x_timeline | P08 | 62.5 s, peak RSS 363 MB | <= 2 GB, <= 300 s | PASS |
| test_perf_project_open_200clips_60min_ready_le_3s (new) | AC-040 open | cold 55.2 ms; samples 55.2, 164.1, 31.1, 31.5, 31.6 ms; max 164.1 ms | <= 3000 ms | PASS |
| test_perf_timeline_200clips_60min_drag_pointer_to_paint_le_100ms | AC-040 drag | p95 move 0.3, move after-frame 2.1, drop 14.2, drop after-frame 15.2 ms | <= 100 ms | PASS |
| test_perf_timeline_200clips_60min_drag_zoomed_out_2pxs_le_100ms | AC-040 drag | p95 0.3 / 2.8 / 16.0 / 20.0 ms | <= 100 ms | PASS |
| fades drag 50 px/s and 2 px/s (project-scale-fades) | AC-040 + 14f | p95 up to 15.6 and 20.9 ms | <= 100 ms | PASS (2 tests) |
| test_perf_proxy_4k_hevc_vfr_60s_le_30s | AC-008 | not run | <= 30 s | SKIPPED |
| test_perf_thumbs_waveform_ready_le_5s | AC-010 | not run | <= 5 s | SKIPPED |

The AC-015 test also asserts that the project in the page holds exactly 3 text overlays. The AC-030 test asserts 10 texts and 50 cues are in the loaded project before the export starts.

Skip: `media-derived.spec.ts` needs `BETO_REAL_MEDIA_DIR` (the owner's 4K phone clips, read only). I did not set it: the brief said to report the skip. `~/BETO-media/real-clips` exists on this machine, so the PM can run `BETO_REAL_MEDIA_DIR=~/BETO-media/real-clips npm run perf:locked -- tests/perf/media-derived.spec.ts` (the spec only reads it). Left unverified by this run: AC-008 (proxy 4K HEVC VFR <= 30 s, spike value 10.7 s on a CFR source) and the timing leg of AC-010 (thumbnail + waveform <= 5 s, from proxy).

## What changed
- preview-playback.spec.ts: `openScene(textCount)` adds a text track T1 (order 3) with `textCount` overlays of 15 s starting at 3 s, 23 s, 43 s. Only the AC-015 test passes 3; the seek test still runs the scene without text. The AC-015 JSON now carries `textOverlays: 3`.
- export-time.spec.ts: adds track T1 (text) with 10 overlays of 6 s (one per 30 s) and track S1 (subtitle) with 50 cues of 4 s (one per 6 s, no overlap in the track). Test name kept.
- project-scale.spec.ts: `bigProject(mediaPath?)` now also sets `fingerprint.durationUs` (needed to pass project validation on open); the existing drag tests call it with no argument and are unchanged (they pass). New test writes 5 copies of the 200-clip project (4 tracks x 50 clips, ~59 min, fresh ids each) under `<userDataDir>/work` (throwaway temp dir), stubs `showOpenDialog`, clicks "Mở" and measures.
  - Clock start: capture-phase `click` on "Mở" in the page (`performance.now()`), before any app handler. Includes the dialog IPC and `project:open`.
  - "Drawn": the first clip of each of the 4 tracks has a `[data-testid=timeline-item]` element with width > 0, then one more `requestAnimationFrame` has fired. The timeline mounts only clips inside the viewport (`visibleItems`), so at the default zoom (50 px/s) the visible set is the first clip of each track. Give-up after 20 s returns -1 and fails.
  - Sample 0 is a cold open from the start screen; samples 1 to 4 open over an already loaded project through the toolbar "Mở". Fresh clip ids make leftover DOM from the previous project irrelevant.
  - All 5 samples must be <= 3000 ms.

## Rulings
- Ruling: clock starts at the click on "Mở", not at the `project:open` IPC call · because `window.api` is a contextBridge object that cannot be wrapped, and the renderer's `openProjectPath` has no test hook, and I may not add production hooks · cost if wrong: the number includes the dialog IPC (~1 ms); it is slightly pessimistic, never optimistic.
- Ruling: "drawn" = first clip of every track present + 1 rAF, not "the last clip of the project" · because the timeline virtualises by viewport, so the last clip (at 3 545 s) is never in the DOM at default zoom · cost if wrong: if the owner reads "ready" as "all 200 clips mounted", this spec does not measure that (it would need a zoom-out hook before open, and zoom is set after load).
- Ruling: kept the test name `test_perf_export_5min_1080p30_2tracks_le_150s`; the phase text calls it `..._le_target` · because the existing name states the 150 s threshold (spike report: AC-030 <= 150 s) and renaming a test breaks any log or report that cites it · cost if wrong: rename in one line.
- Ruling: AC-040 open threshold 3 s taken from FRD NFR-012 ("200 clip mở <= 3 s") and the spike line "AC-040: giữ nguyên"; no threshold changed or invented · cost if wrong: none to the code, only the constant `OPEN_THRESHOLD_MS`.
- Ruling: asset in the opened project points at a real repo fixture (`tests/fixtures/media/generated/coded-1080p30-h264-10s.mp4`, read only) so `project:open` reports no missing assets and no relink dialog appears · cost if wrong: a missing-asset project would add a dialog to the measured path.

## Other notes
- Type-safety scan on the 3 files: 1 HIGH false positive (`{}` as an object literal value), tidied to `undefined`; typecheck, lint and the spec re-ran green after.
- Weak spot to know: the open times (30 to 164 ms) are far under 3 s, so this spec guards against a gross regression (a seconds-long open), not a small one. The 164 ms sample is an over-a-loaded-project open under load 4.6.
- Not touched: src, other tests, dist, out directly, plan files, docs, PROJECT_STATUS.md. No git (not a repo). `perf:locked` ran as is, never inside `with-out-lock` by hand. No lock wait was needed.

## Open questions
1. Do you want AC-008 and AC-010 re-measured now with `BETO_REAL_MEDIA_DIR=~/BETO-media/real-clips` (read only)? Khuyến nghị: yes, run the single spec `media-derived.spec.ts` before closing 14h step 4, because AC-008 and AC-010 are in the step's AC list and are unverified. Hệ quả nếu chọn sai: step 4 is reported as done while two ACs have no number on the final UI build; the 4K HEVC VFR proxy case was never measured on an iPhone-style source. Độ tin cậy: cao.
2. Should the open-time spec also measure "all 200 clips mounted" at a zoomed-out view? Khuyến nghị: no, keep the viewport reading (that is what the user sees as "drawn") unless the owner objects. Hệ quả nếu chọn sai: a mount-all regression at low zoom would not be caught by the open spec (the zoomed-out drag specs would still catch slow drags). Độ tin cậy: trung bình.
3. Machine load was 4.6 to 5.1 during the run. Re-run on an idle machine for the final TEST_REPORT numbers? Khuyến nghị: yes for the final figures, though all margins are already large (fps 29.94 vs 28.5; export 58.7 s vs 150 s). Hệ quả nếu chọn sai: low, the recorded numbers are pessimistic. Độ tin cậy: cao.
