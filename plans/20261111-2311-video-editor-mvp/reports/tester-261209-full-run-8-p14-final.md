## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (T-092, phase 14h step 9, after T-081..T-091) · Range: none (no git run, per brief); failures would be `unclassified`; baseline = reports/tester-261209-full-run-7-p14-after-t084-t085.md
- Typecheck: pass (rc 0) · Lint: pass (rc 0)
- Result: unit 1976 passed / 0 failed (232 files); scripts 253 / 0; integration 196 passed, 1 skipped (BETO_LONG 60-min test, by design), 0 failed (36 files); e2e 262 passed, 4 skipped (zz-ui-review-screens, by design), 0 failed; golden 18 passed; perf 11 passed; gate:release rc 0 · flaky 0
- Verdict: **green** for the CI-style suites (0 failed, 0 flaky). Two requested items NOT measured or not applicable: English UI at 1100 px (no existing spec measures it), AC-036 (closed by T-090, not re-run per brief).
- Machine caveat: NOT idle. Load average at start 4.3 / 5.2 / 5.3 (1/5/15 min) and 4.6-6.5 during the run, 3.0 at end; perf JSON loadAvg 5.2 to 8.6. Something else uses about 4-5 cores. All thresholds still passed with margin.
- Total wall time about 19 min (1146 s, 14:00 to 14:19).

### Commands (SP = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t092)
`*:locked` and `gate:release` were not wrapped in with-out-lock by me (gate:release locks itself inside its script). Each ran on its own call; rc values are real.
| # | Command | rc | Key numbers | Log | sha256 (16) |
|---|---|---|---|---|---|
| 1a | `npm run typecheck` | 0 | no errors | SP/typecheck.txt | 878cbc28f5423aab |
| 1b | `npm run lint` | 0 | no findings | SP/lint.txt | a2b2489e1a01015a |
| 2a | `npm run test:unit` | 0 | 232 files, **1976 passed** / 0 failed | SP/unit.txt | b672010f19504dbe |
| 2b | `npm run test:scripts` | 0 | 253 pass, 0 fail, 0 skipped | SP/scripts.txt | cec02a2ff0824426 |
| 2c | `npm run test:integration` (no BETO_LONG) | 0 | 36 files; **196 passed, 1 skipped** (197); 198.6 s | SP/integration.txt | 9308777d8ae014a7 |
| 3 | `npm run e2e:locked` (whole tests/e2e) | 0 | **262 passed, 4 skipped** (zz-ui-review-screens x4), 5.6 m | SP/e2e.txt | 39cf696108e9d491 |
| 4 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed, 2.9 m; all 18 min SSIM bit-identical to T-088 | SP/golden.txt, SP/golden-now.txt, SP/golden-t088.txt | f31032ae34e38c12 |
| 5 | `BETO_REAL_MEDIA_DIR=$HOME/BETO-media/real-clips npm run perf:locked` | 0 | 11 passed, 5.0 m (see perf table); real-clips sha listing before = after, diff rc 0, empty | SP/perf.txt, SP/sha-before.txt, SP/sha-after.txt | c8ed98f4a4478525 |
| 6 | EN UI at 1100 px | n/a | **not measured** (see below) | n/a | n/a |
| 7 | ffprobe of the AC-008 source (read-only) | 0 | see AC-008 facts | SP/ffprobe-hevc-stream.txt, SP/hevc-vfr-analysis.txt, SP/orig-vfr-analysis.txt | n/a |
| 8 | `npm run gate:release` (last, unwrapped) | 0 | build ok; "no test hooks in .../out"; independent `rg` for `firstRenderLocale|notifyError|__TEST_HOOKS__|BETO_TEST_HOOKS|__BETO` in out/renderer, out/main, out/preload = **0 hits** (rc 1); sanity `createRoot|settings:get` finds 10 (renderer) and 4 (main) | SP/gate-release.txt | a976a70e12eb5589 |

Real-clips listing: 7 files incl. .DS_Store, sha256 of the listing 9c6e0aab7fa341b5 (same value as T-088). Source files only read.

### Comparison vs run 7
| Item | Run 7 | Run 8 | Delta |
|---|---|---|---|
| typecheck / lint | rc 0 / rc 0 | rc 0 / rc 0 | none |
| unit | 232 files, 1963 | 232 files, **1976** | +13 tests, same file count |
| scripts | 253 | 253 | 0 |
| integration | not run | 196 passed + 1 skipped | new column |
| e2e | 233 passed, 0 skipped | **262 passed, 4 skipped** | +29 passed (+4 skipped is the zz screens spec, now in the tree) |
| golden | 18 passed | 18 passed | per-case SSIM identical to T-088 (below) |
| perf | 4 passed | 11 passed | 7 more specs (export, media-derived, preview, open-200) |
| gate:release | rc 0, 0 hook hits | rc 0, 0 hook hits | none |
| bundle | JS 973.08 kB, CSS 27.50 kB | JS 977.19 kB, CSS 29.32 kB | +4.1 kB, +1.8 kB |

The 29 new e2e tests are not individually attributed; timeline-controls-layout.spec.ts (5 tests, all pass) is one new source.

### Golden: min SSIM per case vs T-088 (threshold 0.95)
All 18 cases delta 0.000000 vs T-088 (computed by `join` of SP/golden-now.txt and SP/golden-t088.txt; the 19th line in the t088 file is a parse artefact, not a case). Watch item: **burnin-off-with-cues 0.951486** (T-088 0.951486, headroom +0.0015). Next thinnest: fade-black 0.965785, crossfade-colour-a 0.98454. Others 0.9839 to 0.9961. Unchanged: no drift, no regression.

### AC-040 perf (p95 ms, pointerup+commit -> after-frame, threshold 100)
| Spec | Run 8 | Run 7 |
|---|---|---|
| project-scale 50 px/s | 14.8 | 15.1 |
| project-scale 2 px/s | 20.2 | 19.3 |
| project-scale-fades 50 px/s | 15.2 | 15.3 |
| project-scale-fades 2 px/s | 22.7 | 21.9 |
| pointermove -> after-frame regular (50 / 2) | 2.2 / 2.8 | 2.0 / 2.8 |
| pointermove -> after-frame fades (50 / 2) | 2.3 / 3.6 | 2.2 / 3.6 |
| open 200 clips (AC-040-open), 5 samples | cold 52.4 ms, then 30.8-31.7; threshold 3000 | not run |

Deltas within about 1 ms; the 2 px/s cases are +0.9 and +0.8 ms with the machine loaded.

### Other perf (new in this run, thresholds from the specs)
| Spec | Value | Threshold |
|---|---|---|
| export-100-clips (300 s timeline) | 62.1 s, peak RSS 365 MB | time <= 1x timeline (300 s), RSS <= 2 GB |
| export-time 5 min 1080p30 | 58.8 s | 150 s |
| AC-008 proxy 4K HEVC 60 s | 9.41 s | 30 s (T-088: 15.40 s) |
| AC-010 thumbnails / waveform ready | derived 1.148 s (thumbs 1.148, waveform 0.178) | 5 s |
| AC-015 preview 2 tracks 60 s | 29.90 fps, dropped 5 of 1794 (0.28 %) | fps >= 28.5, drop <= 5 % |
| AC-016 50 random seeks | p50 29.7 ms, p95 31.8 ms, max 87.2 ms | p95 <= 200 ms |

### AC-008 caveat: is the 4K HEVC source VFR?
Source = built by tests/perf/support/real-media-source.ts into `$TMPDIR/beto-perf-media/hevc-vfr-4k-60s-ae710b212538.mov` (reused, buildSeconds 0). Facts from vendor/ffmpeg/bin/ffprobe, read-only:
- Stream: hevc, 2160x3840 (portrait), time_base 1/30000, 1799 frames, duration 59.993267 s.
- `r_frame_rate` = 30000/1001 (29.97). `avg_frame_rate` = 3855000/128557 = 29.9867. They differ by 0.05 %.
- Frame timestamp deltas (all 1798, sorted, unit 1/30000 s): 1793 deltas equal exactly 1001 ticks (33.367 ms); 2 deltas of 1000 ticks, 2 of 1 tick, 1 of 2002 ticks (a single 66.73 ms gap near t = 40.54 s, 2 frames). Min 0.033 ms, max 66.73 ms, mean 33.348 ms.
- Source clips (IMG_7067/7068/7070, read-only): 116-406 frames, deltas 33.33 to 35.00 ms, mean 33.346-33.348 ms, only 1-3 deltas off 33.37 ms each, no gap over 1.5 frames. IMG_7069 is 30/30 fps.
- The spec's own JSON says `"isVfr": false` for the imported asset in both runs (T-088 too).
- Reading: the source is effectively constant frame rate 29.97 with one dropped-frame gap and rounding noise, not a meaningfully variable-rate clip. The test name "vfr" overstates it: the 9.4 s proxy time is a near-CFR measurement. Cause of the lost variability (phone clips are only mildly VFR, then concat plus hevc_videotoolbox re-encode) not investigated. A genuinely VFR 4K HEVC source (frame deltas varying by a large factor) has not been measured.

### Step 6: English UI at 1100 px, timeline controls on one row, no horizontal overflow: NOT MEASURED
- tests/e2e/zz-ui-review-screens.spec.ts only switches to EN inside the Settings dialog (lines 138-141, then back to vi); its 1100 px shots of the editor are Vietnamese. No env switch makes it run the timeline in EN.
- tests/e2e/timeline/timeline-controls-layout.spec.ts runs at 1100 / 1280 / 1440 px but the three width tests are named `_in_vi_` and pass in Vietnamese only (run 8: pass, 451-456 ms each). tests/e2e/text/toolbar-layout.spec.ts covers vi and en at 1100, but that is the toolbar, not the timeline control bar. workspace-layout `test_workspace_at_1100x700_has_no_horizontal_overflow` passed; I did not read which locale it uses.
- A throwaway spec outside the repo is not runnable by the repo's Playwright project, and the brief forbids adding specs to the repo. So: no number for EN timeline controls at 1100 px, no screenshots. Language is applied at the next start (settings test `language_choice_is_applied_at_next_start`), so an EN run needs a seeded setting or restart, which an existing spec would have to do.

### Failure / flaky list
None. No test-results copy or re-run needed.

### Tracked flaky items
- `tests/e2e/integration/thumbnails-waveform.spec.ts:46`: PASS in the full run (3.5 s, test 55 of 266). Tally now 1 FAIL / 12 PASS = 13 attempts (run 7: 1/11 PASS). Cause of the one failure unknown; not closed.
- `tests/unit/main/jobs/job-runner-limits.test.ts` (JOB_STALLED): no failure in 1976 unit tests; I did not run it solo this time. Not closed.
- Integration proxy VFR test budget (T-074): passed inside the 196 (no failure); not isolated by name in the output.

### Not run
- AC-036 60-min export (`BETO_LONG=1`): closed by T-090 per brief; the 1 integration skip is that test.
- zz-ui-review-screens (4 tests): skip by design (BETO_UI_SCREENS unset).
- EN UI at 1100 px (above).

### Writes
This report, /Users/nguyenvanmanh/AI-Workspace/src/OnADate/testing/TEST_REPORT.md, scratchpad SP/, and runner output (out/, golden-artifacts/, test caches). dist/** untouched, no git, no repo source or tests edited. Note: gate:release leaves `out/` as a release build without test hooks.

### Unresolved questions
1. Is the AC-008 evidence good enough while the source is effectively CFR? Khuyến nghị: treat AC-008 as passed on the stated source (9.41 s vs 30 s, 3x margin) but record that no real VFR 4K HEVC clip was measured; if the owner has a genuinely VFR iPhone HEVC clip, add it as a second source and re-measure. Hệ quả nếu chọn sai: the 30 s limit could be missed on a clip whose VFR path costs more, unseen until a user imports it. Độ tin cậy: 70% that a real VFR clip stays under 30 s (3x headroom, proxy is a transcode of fixed cost).
2. Should an EN timeline-controls spec at 1100 px be added by a developer? Khuyến nghị: yes, a small copy of timeline-controls-layout with the English locale seeded (like toolbar-layout does), since EN labels are longer and the vi test already caught a wrap once. Hệ quả nếu chọn sai: an English-only wrap or overflow at the minimum window width stays invisible to CI. Độ tin cậy: 75% that EN still fits (icon-only add-track buttons below 1280 px reduce label width), unmeasured.
3. Keep both flake items (thumbnails-waveform:46 at 1 in 13, job-runner-limits JOB_STALLED) open? Khuyến nghị: yes; send to `debugger` with a kept trace on the next failure. Hệ quả nếu chọn sai: closing hides a timing test that is too tight under load, and this run was on a machine with load 4-6 and still did not fail. Độ tin cậy: 75% that both are load flakes.
4. Re-run on a truly idle machine? Khuyến nghị: not needed for the verdict (all green under load 4-8); re-run only if a perf number is to be quoted as a clean baseline. Hệ quả nếu chọn sai: perf numbers here are slightly pessimistic, not optimistic, so a green stays green. Độ tin cậy: 85%.

## Đã thay đổi
- Only this report and testing/TEST_REPORT.md (P14 final run section), plus scratchpad logs. No source or test edits.

## Đã kiểm chứng
- Steps 1-5 and 8 ran with rc 0, counts above, read from the logs. Golden SSIM identical to T-088 for 18/18. real-clips sha listing unchanged. Test-hook grep 0 hits.
- AC-008 source facts by ffprobe (near-CFR 29.97, one 2-frame gap).

## Chưa kiểm chứng
- EN UI at 1100 px (no spec measures it).
- A truly VFR 4K HEVC source; idle-machine numbers (load 4-6 throughout); job-runner-limits solo run; individual attribution of the +29 e2e tests.

## Còn lại
- Decisions 1-4 above (owner / PM).
