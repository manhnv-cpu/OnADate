## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all except perf · Range: none (no git); baseline = tester-261124-t038-harness-fix-verify.md
- Workspace note: `<REPO>/.claude` does not exist; the `.claude/` root is /Users/nguyenvanmanh/AI-Workspace. Report written at the caller's OUTPUT_PATH (inside the repo's plans/ dir), not the default path.
- Scratch / raw outputs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t041-verify/
- Typecheck: pass (rc=0) · Lint: pass (rc=0, 0 messages)
- Verdict: **RED by the tester rule (1 flaky event, unclassified)**. Everything the T-041 change is supposed to fix is green. The only blemish is 2 jobRunner tests that failed once in the first full unit run and passed in 1 solo re-run each and 5 further full runs.

| Step | Command | rc | Result |
|---|---|---|---|
| 1 | `npm run lint` | 0 | clean |
| 1 | `npm run typecheck` | 0 | clean |
| 1 | `npm run test:unit` (run 1) | **1** | 929 passed, **2 failed** (931), 108 files |
| 1 | `npm run test:unit` re-runs, full suite x5 | 0 x5 | 931/931 each |
| 1 | `npm run test:scripts` | 0 | 130/130 |
| 2 | `npm run test:integration` x5 | 0 x5 | 81/81 each |
| 3 | pause-run.sh 65 (real node+ffmpeg frozen 11:11:37 to 11:12:42) | 0 | 1 passed (7 total, 6 filtered by -t) |
| 3 | pause-run.sh 30 | 0 | 1 passed |
| 4 | new host-sleep file x10 | 0 x10 | 11/11 each, 3.2-3.8 s |
| 5 | `npm run e2e:locked` | 0 | 107 passed (2.1m) |
| 6 | `npm run gate:release` | 0 | build ok, "no test hooks in out" |
| 7 | pgrep fake-ffmpeg before / after | | 90723 90737 90738 90739 90741 90745 90746 both times; nothing killed, no other vitest/playwright/electron/ffmpeg process left |

- Result (best full runs): 931 unit passed (920 + 11 new), 130 scripts, 81 integration, 107 e2e. Failed in run 1: 2. Flaky: 2 (see below). Skipped: 0 counted by CI.
- sha256 (16): unit.txt c178e067c59ab1ab · gate.txt 15fe2b3637fdd1ad · e2e.txt 5f21919c91deb1ca (first 16 of 5f21919c91deb1ca98b5573f41ebd57f...).

## Failures
1. `test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted` tests/unit/main/jobs/job-runner.test.ts:31 · `AssertionError: expected false to be true` inside `vi.waitFor(() => expect(events.some(e => e.name==='progress')).toBe(true))` (the first progress event never arrived within waitFor's default window) · **unclassified** (no RANGE; the job-runner.ts -> run-process.ts path is changed code, the test file is not) · flaky: solo re-run by name rc=0, passed · suspicion: the fake-ffmpeg node child started slowly (cold/load), not proven; a regression in the new timers cannot be excluded from a single event.
2. `test_jobRunner_progress_updates_rearm_the_watchdog_so_a_long_job_is_not_killed` tests/unit/main/jobs/job-runner-limits.test.ts:37 · `Error: Test timed out in 5000ms` · **unclassified** · flaky: solo re-run rc=0, passed · suspicion: same start-up latency/load; this test's own comment says the fake's node start-up is slow under load.

Both ran in the same run (the first unit run, right after lint+typecheck on a cold vitest cache). Evidence of rarity: 0 failures in 5 later full unit runs, 1 extra full JSON-reporter run (931/931), 10 runs of the new file, 5 integration runs, 1 e2e run. Raw: unit.txt, rerun-a.txt, rerun-b.txt, unit-r1..r5.txt. Whether this flake existed before T-041 is NOT verified (no base checkout; t038 did 20 loops of a different scope and recorded 0 flaky).

## Name diff (sorted, LC_ALL=C)
- E2E: identical to e2e-names-261124.txt (107 vs 107, `diff` empty).
- Unit: 920 -> 931; exactly 11 lines added, 0 removed or renamed, all in tests/unit/main/jobs/run-process-host-sleep.test.ts (3 groups: across a host sleep 4, awake 2, timers are released 4, plus 1 real-clock `startLimitTimers` blocked-loop test). Unit names came from `--reporter=json --outputFile.json=<scratch>/unit.json` (passed tests only, `file :: fullName`); the repo's `.vitest/json/output.json` was NOT touched (mtime still Nov 24 10:53:48).
- New baselines saved: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261124b.txt (931) and /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/e2e-names-261124b.txt (107).

## Freeze experiment detail
- Script read first; used unadapted. It stops the whole tree (npm exec, node, node, vendor ffmpeg) 3.5 s in. 65 s freeze: stop 11:11:37, cont 11:12:42, rc=0 (was rc 1 before T-041). 30 s: rc=0. It is a real SIGSTOP/SIGCONT of a real ffmpeg, but not a real macOS suspend.

## Not run
- test:perf, test:golden (not requested). Coverage: not requested. Real host sleep (lid close): not run; only SIGSTOP freeze and the unit tests cover it.

## Open questions
1. Treat the first-run jobRunner failure as pre-existing load flake or as a T-041 regression? Khuyến nghị: do not block T-041 on it; run `npm run test:unit` 10 more times back-to-back right after lint+typecheck (cold) and log failures; if it ever recurs, give job-runner.test.ts:31 and job-runner-limits.test.ts:37 to `debugger`. Hệ quả nếu chọn sai: if it is a regression in run-process.ts (e.g. a timer re-arm path delaying the first progress event), it would ship as a CI flake that fails cancel/stall tests intermittently; if it is a pre-existing flake and we block, we only lose a little time. Độ tin cậy: medium (1 failure in 6 full unit runs; start-up latency fits both failures and the test comments, but no base comparison was done).
2. Should the unit gate for T-041 count "green after 1 solo re-run" as pass? Khuyến nghị: no; keep the tester rule (flaky = red) and let project-manager record it as "red, flaky unclassified, 5 clean reruns" so the decision stays visible. Hệ quả nếu chọn sai: calling it green hides a possible intermittent regression; calling it red may delay closing T-041 by one extra cold-run sample. Độ tin cậy: high.
3. Is a real macOS suspend test (pmset sleepnow / lid close) required for acceptance? Khuyến nghị: do one manual run with a 4K import across a real sleep before release; the SIGSTOP freeze is a faithful stand-in for the timers but not for power-state side effects (child pipes, VideoToolbox). Hệ quả nếu chọn sai: a real-suspend-only behaviour (e.g. VideoToolbox session lost after wake) would show up only for users. Độ tin cậy: medium.
