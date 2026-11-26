## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (+ preview x5, perf informational) · Range: none (no git)
- Logs dir (L): /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/tester-rerun2-261117/
- Typecheck: pass (rc=0) · Lint: pass (rc=0)
- Result: unit 902/902, integration 81/81, scripts 121/121, e2e full 107/107, preview x5 70/70 (14 x 5), gate pass; perf AC-015 FAIL (informational M2) · skipped 0 · flaky 0
- Verdict: green for the gated suites. Perf M2 is red (informational, not a gate): AC-015 fps 23.89 and 22.54 in 2 of 2 runs, baseline 29.94. Classification: unclassified (no RANGE).

| # | Command | rc | Result | Log (under L) | sha256 (16) |
|---|---|---|---|---|---|
| 1a | `npm run lint` | 0 | clean | 1-lint.txt | 672a13c6cfa37005 |
| 1b | `npm run typecheck` | 0 | clean | 1-typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run test:unit` | 0 | 105 files, 902 passed | 2-unit.txt | 3e4d578cea338334 |
| 3 | `npm run test:integration` | 0 | 10 files, 81 passed | 3-integration.txt | 74839d87016fe22b |
| 3b | `npm run test:scripts` (extra, baseline had it) | 0 | 121 pass, 0 fail | 3b-scripts.txt | c99ba204d4744e9c |
| 4 | `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked` | 0 | 107 passed (2.1m) | 4-e2e-full.txt | c101556ee23c9c78 |
| 5 | `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked -- tests/e2e/preview --repeat-each=5` | 0 | 70 passed (2.7m) | 5-preview-x5.txt | e9789b3d2286ab5f |
| 6 | `env -u ELECTRON_RUN_AS_NODE npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 1 | 1 passed, 1 failed (1.4m) | 6-perf.txt | 9d62860501afc9f4 |
| 6b | same, `-g fps_ge_28_5` (one re-run by name, rule 4) | 1 | 1 failed | 6b-perf-rerun.txt | 72b40792ffb4e186 |
| 7 | `npm run gate:release` (last gate) | 0 | "no test hooks in .../out" | 8-gate-release.txt | 4cd7431602ebaa55 |

After the gate I ran one more `npm run test:unit -- --reporter=json` (rc=0, 902/902) only to get test names (2b-unit-json.txt, unit-names.json, names-unit-now.txt). It does not touch `out/`.

## Failures
- `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct` tests/perf/preview-playback.spec.ts:66 (assert at :83, `expect(dropRatio).toBeLessThanOrEqual(0.05)`) · unclassified · not flaky, it fails the same way twice.
  - Run 1: fps 23.89, presented 1433, dropped 366, dropRatio 0.2034. loadavg during run [3.54, 2.83, 2.77].
  - Run 2 (by name): fps 22.54, presented 1352, dropped 447, dropRatio 0.2485. loadavg [3.08, 2.89, 2.82].
  - Baseline (rerun-261117, same M2): fps 29.94, dropped 3 (0.17%), loadavg [2.82, 2.75, 3.32]. Dev report fix round 2 claims fps 29.92 / dropped 4 (0.22%) after the same changes (line 219 of fullstack-developer-261116-p07-preview.md).
  - Load is not the explanation: loadavg is about the same as the baseline run (3.1 to 3.5 vs 2.8). Before run 1, loadavg 1m was 6.92, from my 2.7-minute preview x5 run just before; the perf run itself began from a 1m load that was falling.
  - Suspicion only: a regression in the frame pool or compositor path, or an effect of this machine's state at the time. R-1 (no `loseContext()` in dispose), R-2 (`pool-deps.ts`, release/gain/detach glue) and R-5 are in the changed area. Not diagnosed; `debugger`'s job.
  - Same test passes in the dev's own run, so a third run on a quiet machine (nothing else running, no Electron left over) would separate "machine state" from "code".
- AC-016 `test_perf_preview_50_random_seeks_p95_le_200ms`: passed in run 1 (p95 value is in 6-perf.txt, line 37 region; baseline p95 32 ms).
- Renamed test confirmed in output: `..._60s_fps_ge_28_5_drop_le_5pct` appears (6-perf.txt line 36); the old `..._fps_ge_30_drop_le_5pct` is gone.

## Test-name diff against baseline
- e2e (names from baseline 5-e2e-run1.txt vs 4-e2e-full.txt, in L as names-e2e-base.txt / names-e2e-now.txt): 106 vs 107 names.
  - Removed: none. Renamed: none.
  - Added: `tests/e2e/preview/pool-and-context.spec.ts` `test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context` (the R-1 test).
  - Line numbers moved in two existing preview tests (21 to 23, 41 to 43); names unchanged.
- perf: one rename only, as expected (`fps_ge_30` to `fps_ge_28_5`). AC-016 name unchanged.
- unit: NOT diffable by name. The baseline 2-unit.txt used the default reporter, so it holds no test names, and there is no git to rebuild the old list. Count only: 896 to 902 (+6, matches the dev's 902). I saved the current names for next time: L/names-unit-now.txt (902 lines, sha256 10773189c41ff573). Removed/renamed unit tests: unknown.
- integration, scripts: counts equal to baseline (81, 121); names not compared.

## Not run
- M1 8 GB perf (machine not available). Full-suite coverage not requested.
- Logs show WARN lines (`ffprobe exceeded its time limit`, `project io failed`, `ensureDerived ... skipped`); the tests that provoke them passed, I treated them as expected test output.

## Unresolved questions
1. AC-015 fails reproducibly on M2 now (23.9 / 22.5 fps), while the dev measured 29.92 after the same fix round. Do you want a `debugger` pass before P07 is closed?
   - Khuyến nghị: yes. First rerun the perf test once on a quiet machine, then, if it still fails, debug the frame pool / compositor release path against R-1 and R-2.
   - Hệ quả nếu chọn sai: P09 to P14 build on an engine that may drop about 20% of frames, and the loss is found late, on the M1 run in P14.
   - Độ tin cậy: medium (2 of 2 failures, load excluded as far as loadavg shows, cause unknown).
2. Is the perf test a gate for closing P07? The brief calls it informational M2 and the dev did not claim AC-015 PASS.
   - Khuyến nghị: treat it as non-gating for the fix round, but record the failure in the P07 status.
   - Hệ quả nếu chọn sai: closing P07 as green hides a real regression; blocking on it holds the phase for a machine-dependent number.
   - Độ tin cậy: medium.
3. Unit test names cannot be compared with the baseline. Should the baseline logs use `--reporter=json` from now on?
   - Khuyến nghị: yes, keep unit-names.json from this run as the new baseline.
   - Hệ quả nếu chọn sai: a deleted or renamed unit test stays invisible next round.
   - Độ tin cậy: high.
