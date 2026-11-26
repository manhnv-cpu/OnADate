## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (not git) · Scope: all + repeat probes · Range: none (no git run; no failures occurred, so nothing to classify). Baseline: tester-261115-full-run-p05-t027-final.md
- Logs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/tester-p06-p07/ (sha256 first 16 chars below)
- Typecheck: pass (rc=0, tsc node+web, no output) sha 19eb51a1dc1b7487 · Lint: pass (eslint ., rc=0, no output) sha 672a13c6cfa37005 (both identical to baseline output hashes)
- Unit: `npm run test:unit` rc=0 · 101 files, 847 passed, 0 failed · 9.6s · sha ba3a9be5a479f8b7 (baseline 90 files / 773)
- Integration: `npm run test:integration` rc=0 · 9 files, 74 passed, 0 failed · 40.8s · sha 5038e1abd6205fd8 (baseline 6 / 52; local-only, CI job `if: false`)
- Scripts: `npm run test:scripts` rc=0 · 111 pass, 0 fail, 0 skipped · sha cae254353d71f3b7 (baseline 111)
- E2E full `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` (workers=1, retries=0):
  - run 1 rc=0, 104 passed, 124s, sha 11ad6dfa57455b61
  - run 2 rc=0, 104 passed, 126s, sha 3a4876c684eb0da4
  - 104 = baseline 89 + 4 relink + 11 preview. 0 failed, 0 skipped, 0 flaky (no `flaky`/`skipped` line in either output).
- E2E repeat probe: `BETO_TEST_HOOKS=1 electron-vite build` rc=0 then `playwright test --project=e2e tests/e2e/relink tests/e2e/preview --repeat-each=5` rc=0 · 75 passed (15 tests x 5) · 198s · 0 failed, 0 flaky · sha a31a18492068b95f
- Perf (informational, not AC PASS): `npm run test:perf -- tests/perf/preview-playback.spec.ts` rc=0 · 2 passed · 84s · sha 89304db73b206d85. Printed `PERF_JSON`:
  - AC-015: fps 29.77 (threshold 28.5), presented 1786, dropped 13, dropRatio 0.72% (threshold 5%)
  - AC-016: 50 seeks, p50 30 ms, p95 32 ms, max 80.4 ms (threshold p95 200 ms)
  - Machine: Apple M2, 8 cores. loadAvg during the runs 5.67 / 4.95 (other work on the machine, not mine). Dev's numbers: fps 29.92, dropped 0.22%, seek p95 32.1 ms. M2 16 GB, not M1 8 GB: AC-015/AC-016 not closed here (P14).
- job-runner flake probe: `npx vitest run --project unit tests/unit/main/jobs/job-runner.test.ts` x20 sequential: 20/20 rc=0, 13 passed each (jr-1..20.txt, flake-summary.txt). It also passed inside the full unit run and the integration run. Not reproduced; root cause still unconfirmed. Probe ran at loadAvg 1.5-3 (not under deliberate load).
- Final gate (LAST): `rm -rf out && npm run build` rc=0 sha 292e8362ca3b6923 · `npm run check:test-hooks` rc=0 "no test hooks in .../out" sha 9c932fdff21340ea. out/ now holds the production build (main, preload, renderer).
- Result: unit 847 + integration 74 + scripts 111 passed; e2e 104 x2 passed; repeat 75 passed; perf 2 passed; 0 failed, 0 skipped, 0 flaky · Verdict: green
- Failures: none
- Not run: test:golden (not requested); M1 8 GB perf; git range classification (no failures, none needed).
- Coverage: not requested
- Limits: WARN/INFO lines in unit and integration output (project io failed, relink search stopped at file limit, ensureDerived skipped, ffprobe exceeded time limit) come from passing tests that exercise error paths; not failures. Log meta in them carries codes/reasons only (e.g. `{"code":"IO_PERMISSION_DENIED","reason":"not-granted"}`); the unit test `log-meta-carries-codes-only` passed in the unit run. The report location is inside REPO because the caller named it. Source and tests untouched. No git run.
- Deltas vs dev reports: dev claimed unit 836 (P06) then 847 (P07), integration relink 22, e2e relink 4 + preview 11: all match what I ran.

## Unresolved questions
- job-runner.test.ts flake: 20/20 pass again, root cause unconfirmed. Khuyến nghị: run the 20x probe under deliberate CPU load (parallel full unit + e2e), or keep the "root cause unconfirmed" note open in PROJECT_STATUS.md. Hệ quả nếu chọn sai: intermittent red on a loaded CI runner gets blamed on the wrong change. Độ tin cậy: medium.
- AC-015/AC-016 passed on M2 16 GB only. Khuyến nghị: record both as "pending M1 8 GB check (P14)", not PASS. Hệ quả nếu chọn sai: perf claim marked met without the target hardware. Độ tin cậy: high.
- Perf run happened at loadAvg ~5, so fps/dropped (13 of 1799 vs dev 4) are noisier than a clean run. Khuyến nghị: rerun on an idle machine at P14 before using the numbers. Hệ quả nếu chọn sai: baseline drift of a few drops read as a regression or as headroom. Độ tin cậy: medium.
