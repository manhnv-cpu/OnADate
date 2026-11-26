# debugger-261124-t038-jobs-hang

T-038 (P1). Investigation 2026-11-24 09:37:43 to 09:46 +07. Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t038/`. No source or test edited. No git.

## Summary
- Symptom: `Error: jobs did not finish in time` at `tests/integration/media/media-harness.ts:60` in two tests at once (relink 5 assets, import 4K HEVC). Each ran 490 s on 2026-11-20 and 943 s on 2026-11-17. Reruns are green.
- Root cause: the host went to sleep during the run. This is not a job-runner hang. `idle()` measures its deadline with `Date.now()` (`media-harness.ts:58-60`), and the wall clock jumps forward across a sleep. Node's monotonic clock also counts sleep on this Mac, so every overdue timer fires at once on wake. The 50 ms poll timer in `idle()` is the earliest of them, so `idle()` throws before vitest's 120 s timeout can fire. The jobs were healthy.
- Confidence: cao for 2026-11-20 (power log + reproduction). The 943 s case on 2026-11-17 fits the same pattern but is not proven: the power log only goes back to 2026-11-17 09:52:53.
- Reproduction: I injected a +200 s `Date.now()` jump mid-job (`wall-jump.mjs`). Result: both tests failed with the exact message in 2.8 s, rc=1. The control runs were 5/5 green, rc=0, 9-10 s each.
- Introduced by: the harness design (`idle()` uses a wall-clock deadline of 110 s, shorter than the 120 s vitest timeout, and reports no job state). It also needs a host that sleeps during unattended runs. No single commit (no git).
- Fix belongs in: `tests/integration/media/media-harness.ts:57-63` and the `test:integration` run environment. Owner: fullstack-developer (tests). A separate product issue from the same cause is in `src/main/ffmpeg/run-process.ts:60-66` plus the main-process power handling (none exists today). Owner: fullstack-developer, after the decision in question 1.
- Blast radius: (1) Test-only for the hang itself. (2) Product: if the Mac sleeps for more than 60 s while an ffmpeg job runs, the job fails with `JOB_STALLED` on wake. This was reproduced with a 65 s freeze (E3). It affects proxy, thumbnail and waveform jobs today, the P08 export job later, the ffprobe 30 s timeout, and the `Date.now()` deadline of the relink folder search (`relink-service.ts:107-108`).

## Timeline (2026-11-20 run, from files read this session)
1. 21:27:41: `DarkWake ... rtc/Maintenance Using AC` (pmset log).
2. 21:28:20: vitest `Start at 21:28:20` (`tester-final-261120/integration.txt`).
3. 21:28:26: `Entering Sleep state due to 'Maintenance Sleep' ... 485 secs` (pmset log). Both tests were inside `idle()`, waiting for derived jobs.
4. 21:36:31: `DarkWake from Deep Idle ... wifibt`. The sleep lasted 8 min 5 s, about 485 s.
5. On wake, both workers threw from `idle()`. vitest reported `490211ms` (relink) and `490366ms` (import), and a total run time of `Duration 520.84s`. 21:28:20 + 520.8 s = 21:37:01, right after the wake.

Two separate worker processes failing at the same moment with the same ~490 s duration points to one shared external event, not two independent job hangs.

## Evidence
- Harness: `media-harness.ts:57-61`. The deadline is `Date.now() + 110_000` and the loop polls every 50 ms. The integration project has `testTimeout: 120_000` (`vitest.config.mts`). A genuine job hang would therefore fail at about 110 s. A failure at 490 s or 943 s means the clock jumped.
- The clocks count sleep. `node -e` comparing `process.hrtime` with `kern.boottime` gives hrtime 14,670,956.9 s against 14,670,939.5 s of wall time since boot (boot 2026-06-07, 528 `Entering Sleep` entries in the log). Electron (`ELECTRON_RUN_AS_NODE`, uv 1.52.1) gives 14,670,957.2 against 14,670,939.7. So libuv timers and `performance.now` (vitest's duration clock, `run.CjdgFZiW.js:3529`) both include sleep time. Every timer whose deadline passed during the sleep fires at once on wake.
- vitest's timeout is a timer (`withTimeout`, `node_modules/vitest/dist/chunks/run.CjdgFZiW.js`). On wake it is overdue too, but the 50 ms poll timer in `idle()` expired earlier, so it runs first and the harness message wins.
- Job runner code reading found no path that explains a hang matching the sleep length. Two latent gaps exist, neither observed:
  - `run-process.ts:94` settles only on `'close'`. If a grandchild kept the stdio pipes open after SIGKILL, the job would never leave `all`. There is no timer after `killTimer`. ffmpeg does not fork, so the risk is low.
  - `job-runner.ts:70` awaits `finalizeSuccess` and `onSuccess` without a bound. A never-settling `onSuccess` would keep the job in `list()` forever.
  - Either gap would show up as a failure at 110 s, not at the sleep length.
- Orphans: pids 90723 and 90737-90746 have PPID 1 and started `Sat Nov 14 18:30:27-43`. They run from the old `rr1` mutation copy (`tests/unit/main/jobs/fake-ffmpeg.mjs`), whose `hang-silent` mode is `setInterval(() => undefined, 1000)` (line 55-56). It writes nothing, so it never gets EPIPE when its parent dies. These are unit-test fakes and are unrelated to the integration tests, which use `vendor/ffmpeg/bin`. They were present during every green run, including mine.
- After E2, 2 real ffmpeg processes outlived the failed vitest run for under 4 s (`pgrep` showed 2, then 0 at 09:42:35). Real ffmpeg dies on the closed progress pipe.
- Product: `rg powerSaveBlocker|powerMonitor|suspend|resume src/main` finds nothing. The watchdog is `STALL_WATCHDOG_MS = 60_000` (`ffmpeg-spawn-policy.ts:18`), and a stalled job maps to `JOB_STALLED 'The job stopped making progress'` (`job-errors.ts:48-50`).

## Experiments (all wrapped in `caffeinate -i` plus a perl `alarm` wall cap; logs in scratch t038/)
| # | Change | Command | Result |
|---|---|---|---|
| E1 | none (control) | `npx vitest run --project integration relink.test.ts import.test.ts -t '<both names>'` x5 (`base-1..5.txt`) | rc=0 x5, `2 passed`, 9-10 s each. Before and after: 7 old fake-ffmpeg pids only, 0 ffmpeg |
| E2 | +200 s `Date.now()` jump (SIGUSR2 to node workers about 3 s in), timers untouched | `jump-run.sh` (`jump-1.txt`) | rc=1. Both tests `×` with `Error: jobs did not finish in time` at `media-harness.ts:60:42`, 2816 ms and 2742 ms. Exact symptom, healthy jobs |
| E3a | SIGSTOP the whole tree (node and ffmpeg) for 30 s, 3.5 s into the 4K test | `pause-run.sh 30` (`pause-30.txt`) | rc=0, `1 passed` |
| E3b | same freeze, 65 s (above the 60 s watchdog) | `pause-run.sh 65` (`pause-65.txt`) | rc=1, `AssertionError: expected 0.5540027586003636 to be greater than 0.9` at `import.test.ts:54`. The proxy job ended at 55% progress, not with a harness timeout. Inferred cause: the 60 s watchdog fired on resume. The 240 s wall limit and cancel do not apply here. The stall reason was not read from the events because the test does not print them |
| prior | SIGSTOP 130 s (previous debugger's scratch `debug-jobs-hang/pause-130.txt`, read only) | | `jobs did not finish in time`, `Duration 132.90s`. Consistent with E2 |

Processes after the experiments: `pgrep -fl "vitest|caffeinate|vendor/ffmpeg"` is empty. fake-ffmpeg shows the same 7 old pids. I left nothing running.

Why the previous debugger ran 3+ hours: `debug-jobs-hang/pause-75.txt.meta` records `stop 00:08:48` and `cont 02:43:56` for a 75 s `sleep`, and `Duration 9310.75s`. The host itself slept during that experiment, which is the same cause.

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| H1 | Host sleep makes the wall clock jump past the `idle()` deadline | pmset log at 21:28-21:37 on 2026-11-20, plus E2 | Confirmed for 11-20. 11-17 not checkable (log rolled) |
| H2 | A real job-runner hang (slot not released, promise not settled) | E1 x5 green. A real hang fails at about 110 s, never 490 s or 943 s. Code reading found no such path in the harness config | Rejected as the cause of the observed failures. The latent gaps above are untested |
| H3 | Orphan hang-silent fakes interfere | Present in every green run; different binary path | Rejected |
| H4 | CPU starvation | E1 runs normally; a 30 s freeze passes; failures match the sleep length | Rejected for these failures. The `job-runner.test.ts` load flake was not investigated (different mechanism, unit test) |

## Proposed fix (not applied)
A. Test harness (`media-harness.ts:57-63`). This fixes the test-only symptom.
- Detect a suspend. If two consecutive polls are more than 5 s apart, add the gap to the deadline (or fail with `host was suspended for N s`).
- When the deadline really passes, put `runner.list()` (kind, ratio) into the error message, so a real hang can be told apart from a suspend.
- Keep the deadline below the vitest timeout, as it is today.
- Run `test:integration`, `test:e2e` and `test:perf` under `caffeinate -i` on darwin, as the tester already did by hand from 4a on.
- Regression test: a unit test of `idle()` with a fake runner whose `list()` stays non-empty for 3 polls, where the clock jumps 200 s between poll 1 and poll 2. It must not throw `jobs did not finish in time`. Today it does, and E2 shows this end to end.

B. Product (decision needed, question 1). The jobs should survive a suspend.
- Option 1: in `run-process.ts`, add a 1 s heartbeat timer. On wake, libuv runs overdue timers in expiry order, so the heartbeat (expiry about sleep start + 1 s) fires before the watchdog (about sleep start + 60 s). A gap above 5 s means a suspend, and the heartbeat then re-arms the watchdog and extends the wall-clock timer by the gap.
- Option 2: in main, wire `powerMonitor` `suspend`/`resume` into the runner. On its own this is not enough, because `resume` may arrive after the overdue watchdog has already fired.
- Add `powerSaveBlocker.start('prevent-app-suspension')` while an export runs (P08). This stops idle sleep but not a lid close.
- Regression test: an integration test that SIGSTOPs only the child ffmpeg is not equivalent, because the runner's own clock must jump. Use an injectable timer/clock in `runProcess` and simulate "all timers overdue by 65 s at once". Expect `ok`. Today the result is `stalled`. Acceptance check: `pause-run.sh 65` must pass, as `pause-run.sh 30` does today.

## Risks and side effects of the fix
- Extending the harness deadline by the suspend gap could hide a real hang that coincides with a sleep. Listing the stuck jobs in the error message limits this.
- A heartbeat that re-arms the watchdog after a gap must not also re-arm it for a genuinely stalled ffmpeg. Re-arm once per gap, not forever.
- `caffeinate` exists only on darwin. Guard the npm script, or put it in the runner wrapper.

## Questions for the user
1. Should an ffmpeg job (proxy now, export in P08) survive a Mac sleep, or is failing with `JOB_STALLED` on wake acceptable?
   - Khuyến nghị: make it survive (option B1, plus powerSaveBlocker during export). A failed 20-minute export after a lid close reads as a product bug.
   - Hệ quả nếu chọn sai: if left as is, users who close the lid mid-export get "The job stopped making progress" and must restart the export. If fixed but not needed, the cost is about 1 small module and 1 test.
   - Độ tin cậy: cao that the failure happens (E3b plus the clock measurement); trung bình on how often users hit it.
2. Is the harness fix (A) enough to close T-038, with B tracked as a new task?
   - Khuyến nghị: yes. Close T-038 with A and open a separate P1/P2 task for B before P08 export.
   - Hệ quả nếu chọn sai: if B is merged into T-038, the flake fix waits on a product design decision; if B is dropped, the export bug ships.
   - Độ tin cậy: cao.
3. Should the 7 old orphan fake-ffmpeg processes (pids 90723, 90737-90746) be killed by the human?
   - Khuyến nghị: yes, by the human (they are not mine). They are harmless to these tests but cost memory and confuse process counts.
   - Hệ quả nếu chọn sai: none for correctness; they keep showing up in every tester report.
   - Độ tin cậy: cao.
