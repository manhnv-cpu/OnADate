## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: T-058 fix round 1 re-verify (typecheck, lint, unit, integration/golden, golden x2, e2e integration, gate) · Range: none (no git run; compared to tester-261127-t058-verify.md and the 261127 name baselines). Nothing failed, so nothing to classify new vs pre-existing.
- Typecheck: pass (rc 0) · Lint: pass (rc 0, no output)
- Result: unit 1238 passed (148 files) · integration/golden 8 passed · golden 3 passed x2 · e2e integration 2 passed · gate pass. 0 failed, 0 flaky, 0 skipped. Verdict: **green**
- Dev claims confirmed: yes. Unit 1238 (+3), golden counts, min SSIM and durations match the "Fix round 1" table.
- Not run: full integration, full e2e, scripts and perf suites (caller scoped this round). Full e2e count was not re-measured; only `playwright --list` (117, unchanged).
- Coverage: not requested

## Commands (cwd repo, one run each, sequence as asked)
Raw output dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p09/ (`tfix1-*.txt`, each ends with `rc=`).
| # | Command | rc | Result | File |
|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | tsc node + web clean | tfix1-tc.txt |
| 2 | `npm run lint` | 0 | eslint no findings | tfix1-lint.txt |
| 3 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=.../tfix1-unit.json` | 0 | 148 files passed; 1238 tests passed; 13.03 s | tfix1-unit.txt, tfix1-unit.json |
| 4 | `npm run test:integration -- tests/integration/golden` | 0 | 1 file, 8 passed; 692 ms | tfix1-int.txt |
| 5 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` run 1 | 0 | 3 passed (32.0 s) | tfix1-golden1.txt |
| 6 | same, run 2 | 0 | 3 passed (32.2 s) | tfix1-golden2.txt |
| 7 | `npm run e2e:locked -- tests/e2e/integration` | 0 | 2 passed (7.5 s) | tfix1-e2e.txt |
| 8 | `npm run gate:release` (last Electron run) | 0 | `no test hooks in .../OnADate/out` | tfix1-gate.txt |
| 9 | Extra, name capture: `npm run test:integration -- tests/integration/golden --reporter=json ...`, `npx playwright test --list --project=e2e` and `--project=golden` (list only, after gate) | 0 | 8 passed; 117 tests / 29 files; 3 tests / 2 files | tfix1-int.json, tfix1-e2e-list.txt, tfix1-golden-list.txt |

## Golden min SSIM and duration (run 1 / run 2, identical SSIM to 6 digits; equal to prior tester report)
| Case | min SSIM | Time run1 / run2 (GOLDEN_JSON ms) | Playwright time run1 |
|---|---|---|---|
| `test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095` | 0.991551 (mean 0.992757) | 13001 / 13185 ms | 14.0 s |
| `test_golden_two_tracks_cuts_1080p_boundary_frames_ssim_ge_095` | 0.991731 | 10992 / 11049 ms | 11.4 s |
| `test_golden_harness_720p_single_clip_20_preview_and_export_frame_codes_match` | 0.983918 (mean 0.986005) | 6310 / 6354 ms | 6.3 s |
All >= 0.95 (NFR-004); each case well under 3 min; suite 32 s. The new frame-code assertions pass on real code.

## Test-name diff vs 261127 baselines (multiset, `LC_ALL=C` sorted, duplicates 0)
- Unit: 1235 -> 1238. Removed: **none**. Added 3, all in `tests/unit/golden/golden-frames.test.ts` (M3):
  - `test_golden_evenSampleTimesUs_12s_30fps_20_samples_are_evenly_spread_from_frame_1_to_358`
  - `test_golden_evenSampleTimesUs_count_equal_to_interior_frames_returns_each_once`
  - `test_golden_evenSampleTimesUs_one_sample_is_the_middle_interior_frame`
- E2E: 117 -> 117. Removed none, added none. Identical lines including file:line.
- Golden (3 playwright + 8 integration = 11 -> 11): removed none, added none by name. Only line numbers moved (`baseline-cuts.spec.ts` 28 -> 50 and 42 -> 65; `harness-self-check.spec.ts` 16 -> 15), expected after the new code assertions. Baseline files not modified (current lists are in the scratchpad: tfix1-unit-names.txt, tfix1-e2e-names.txt, tfix1-golden-names.txt).

## Hygiene after runs
- `pgrep -fl vendor/ffmpeg`: empty (rc 1). PIDs 90723..90746 not touched.
- `$TMPDIR` (/var/folders/y0/zm55mlcs14bd_w5m9_8phjlc0000gn/T/): no `beto-golden-*`, no `beto-frames-*`. Listed only; not deleted.
- Observation (not T-058): 85 other `beto-*` dirs are in `$TMPDIR` (dsvc 32, e2e-cache 13, e2e-ud 12, fakebin 7, jobs 6, media-it 7, probe 6, e2e-export 1, perf-media 1). They come from other suites and earlier runs, since I ran no media/jobs/perf suites this round; I did not trace which run left them. The golden and frames prefixes the fix touches are clean.
- `out/` is a release build (gate:release was the last Electron run).

## Limits
- Frame-code assertions and the harness shutdown fix were not re-mutated here; I only re-ran the dev's final commands. The earlier independent mutants (explicit times, offsetPx) were done in the prior report. The dev's own mutation evidence (`mutlogs/fix1-*.txt`) was not re-executed.
- Dev's L1/L5 closures are "by reading" or not re-run as a mutation (per dev report); not verified by me beyond green runs.

## Unresolved questions
- None blocking. One for the owner:
  - 85 stale `beto-*` temp dirs in `$TMPDIR` from other suites: delete them, or leave? Khuyến nghị: leave for now and file a backlog item (T-059 or similar) to make those suites clean up after themselves; no deletion from tester (no `rm`). Hệ quả nếu chọn sai: if a suite leaks every run, `$TMPDIR` grows and may hide a golden leak under the noise; if they are deleted while another agent is running, that agent's test can fail. Độ tin cậy: medium (the source suites were not traced).
