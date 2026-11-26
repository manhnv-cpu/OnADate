## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (T-030 relink fix rounds 1+2, T-031 preview fix round 1, T-032 locked build/e2e scripts) · Range: none (no git; classified against baseline report tester-261116-full-run-p06-p07.md)
- Logs dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/tester-rerun-261117/ (each command run to its own file; sha256 first 16 chars below)
- Typecheck: pass (rc=0) · Lint: pass (rc=0, no output beyond banner)
- Result: all suites 0 failed, 0 skipped, 0 flaky · Verdict: green
- Failures: none
- Not run: nothing from the requested list was skipped. Golden project (`test:golden`) was not requested.
- Coverage: not requested

## Results table (in requested order)

| # | Command | rc | Counts | Baseline | Log (sha256/16) |
|---|---|---|---|---|---|
| 1a | `npm run lint` | 0 | clean | n/a | 1-lint.txt (672a13c6cfa37005) |
| 1b | `npm run typecheck` | 0 | clean | n/a | 1-typecheck.txt (19eb51a1dc1b7487) |
| 2 | `npm run test:unit` | 0 | 104 files, 896 passed | 847 | 2-unit.txt (cd781a25fe2800c4) |
| 3 | `npm run test:integration` | 0 | 10 files, 81 passed | 74 | 3-integration.txt (862fac14c8bda38d) |
| 4 | `npm run test:scripts` | 0 | 121 pass, 0 fail, 0 skipped, 0 cancelled | 111 | 4-scripts.txt (3e330b7c23096ad6) |
| 5a | `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked` (run 1) | 0 | 106 passed (2.1m) | 104 | 5-e2e-run1.txt (cd3583f430598d63) |
| 5b | same, run 2 | 0 | 106 passed (2.1m) | 104 | 5-e2e-run2.txt (07e5ed5561bed49a) |
| 6 | `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked -- tests/e2e/relink tests/e2e/preview --repeat-each=5` | 0 | 85 passed (3.6m) = 17 tests x5 | 75 (15 x5) | 6-relink-preview-x5.txt (b1d1048ecd966e4c) |
| 7 | `env -u ELECTRON_RUN_AS_NODE npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed (1.4m) | informational | 7-perf.txt (b9eb3f9207504b59) |
| 8 | `npm run gate:release` | 0 | prints `no test hooks in /Users/nguyenvanmanh/AI-Workspace/src/OnADate/out` (line 37) | n/a | 8-gate-release.txt (8cd84066e2fa2086) |

Counts increased against baseline in every suite (unit +49, integration +7, scripts +10, e2e +2, relink+preview +10 across 2 more tests). No count went down; no test missing from the baseline list was checked by name (counts only).

## Perf (informational, M2)
- AC-015 (`test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_30_drop_le_5pct`): fps 29.94, presented 1796, dropped 3, dropRatio 0.00167. Thresholds in the JSON: fps 28.5, dropRatio 0.05. Pass. Note: the test name says `fps_ge_30` but the enforced threshold is 28.5 and measured fps is 29.94 (< 30).
- AC-016 (`test_perf_preview_50_random_seeks_p95_le_200ms`): 50 seeks, p50 30 ms, p95 32 ms, max 89.7 ms, threshold 200 ms. Pass.
- Machine: Apple M2, 8 cores. loadavg before the perf run `3.72 2.77 3.38` (7-loadavg-before.txt); inside the test JSON `2.82 2.75 3.32` (AC-015) and `2.7 2.72 3.31` (AC-016); after `2.70 2.72 3.31` (7-loadavg-after.txt). A code-reviewer was possibly active on the machine; the load is moderate, not idle.

## Lock and safety checks
- Lock dir `/var/folders/y0/zm55mlcs14bd_w5m9_8phjlc0000gn/T/onadate-out.lock` (os.tmpdir()/onadate-out.lock): absent before the run (after reading the tmpdir) and absent at the end (`ls` -> No such file or directory, checked after gate:release).
- No command I ran contained `rm -rf`, `rm`, or an `until mkdir` loop. The only filesystem command I wrote was `mkdir -p` for the scratchpad log dir. `gate:release` internally runs the project's own `clean-out.mjs` script (a project npm script, not typed by me).
- No git commands run. No source or test edits. Wrote only this report and scratchpad logs.
- Concurrency: the e2e and gate runs never saw a lock conflict; no run was blocked or retried. No test was re-run to get a pass (no failures occurred).

## Observations (not failures)
- npm prints a "new major version of npm available" notice at the end of the e2e/perf runs. Harmless.
- Unit/integration logs contain WARN lines from tests that exercise skip/refuse paths (relink outside chosen folder, ensureDerived unreadable/changed files). These are expected log output from passing tests; rc=0 and no failures.
- Secrets: none printed.

## Unresolved questions
1. AC-015 test name says `fps_ge_30` but the spec enforces fps >= 28.5 (measured 29.94, below 30). Rename the test or tighten the threshold?
   - Khuyến nghị: rename the test to match the real 28.5 threshold, or document in the spec that 28.5 is the accepted floor (M2, loaded machine).
   - Hệ quả nếu chọn sai: a name promising 30 fps hides a looser gate; a reader may believe 30 fps is verified. Tightening to 30 could make the test fail on a loaded machine (measured 29.94).
   - Độ tin cậy: 0.8 (I read the threshold from the PERF_JSON output, not the spec file).
2. Counts rose against the baseline but I compared totals, not test names. Should the next run diff the test list by name against the baseline?
   - Khuyến nghị: not needed unless the reviewer suspects a deleted or renamed test; diffing names is a cheap follow-up if so.
   - Hệ quả nếu chọn sai: a removed test balanced by an added test would pass an equal-count check unnoticed (here counts only grew, so the risk is low).
   - Độ tin cậy: 0.85.
