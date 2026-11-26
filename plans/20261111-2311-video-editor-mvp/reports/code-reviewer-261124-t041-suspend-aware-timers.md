# Code review: T-041 suspend-aware timers (ffmpeg jobs survive host sleep)

Reviewer: code-reviewer, 2026-11-24. Range: no git history; the three files named by the caller were read directly (no base/head; no diff).

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (tester holds the `out/` lock; caller said not to)
- Tests: 931/931 unit (`npm run test:unit`, 108 files, exit 0, run by me). Integration not run by me (dev reports 81/81). e2e/perf/gate not run (tester).
- Handoffs: none
- Plan tasks: 1/1 (T-041), missing: none. `powerSaveBlocker` is moved to P08 by the owner; relink `Date.now()` deadline is T-043.

## Scope
- Files reviewed: `src/main/ffmpeg/suspend-aware-timers.ts` (90 lines), `src/main/ffmpeg/run-process.ts` (107), `tests/unit/main/jobs/run-process-host-sleep.test.ts` (199). Context: `ffmpeg-spawn-policy.ts` (`MAX_TIMER_MS`, `defaultJobTimeoutMs`), debugger and dev reports, `pause-65.txt(.meta)` (read, not re-run: rc=0, 1 passed, stop 11:01:48 / cont 11:02:54).
- Scanners: security-scanner 0 findings, type-safety-check 0 findings (3 files).
- Scratch work (repo untouched): copy in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/t041-review/w`, scripts `run.sh`, `node-order.mjs`.

## Answers to the focus questions

1. **Does Node run the heartbeat first and does `clearTimeout` stop an overdue, not-yet-run timer?** Yes. Real-Node check (`node-order.mjs`, Node v24.15.0): wall 300 ms, watchdog 500 ms, other 700 ms, heartbeat 100 ms that clears wall and watchdog, loop blocked 1000 ms. Result: `beat | other(700) FIRED`. The cleared timers did not run, the uncleared one did. Node runs timer lists in expiry order (one list per duration) and unlinks a cleared timer from its list. The heartbeat's list expires first because its expiry is at most `lastBeat + 1 s`. Residual race: if the watchdog or wall expiry falls inside the last second before the sleep starts, it fires first on wake. That means the child was silent for about 59 s, or the job was within 1 s of its limit, anyway. Negligible (Low, not filed). Electron 45's bundled Node was not run; the timer algorithm has not changed across recent majors.
2. **Can a genuine stall be masked?** Partly, see Medium M2. An isolated block or sleep only extends by its own length and the watchdog restarts from a full 60 s, so a truly stalled child is still caught within 60 s after wake. Repeated 1-off blocks are bounded by how often the loop is blocked. The loop being late by more than 5 s on every beat disables both limits.
3. **`MAX_TIMER_MS` cap.** Preserved. After a suspend, remaining = `wallDeadline - now` = `limit - awake time`, never above the original limit, so the re-arm cannot exceed `2^31-1`. I confirmed with a scratch test (wall = `2**31-1`, 65 s jump, max ms asked = `2**31-1`) and confirmed that Node really turns 2147488647 into 1 ms (`TimeoutOverflowWarning`), so the cap matters and holds.
4. **Handles cleared on every finish path.** `finish()` runs `limits.dispose()` (heartbeat, wall, watchdog) and `killTimer?.cancel()`. Paths: ok, exit, signal, spawn-error (`child.once('error')` -> `finish`), timeout/stalled/cancelled (via `close`). Test coverage: ok, timeout, cancelled, default clock. Not covered by a test: spawn-error (Low L3). Mutants: deleting `heartbeat.cancel()`, `wall.cancel()` or `killTimer?.cancel()` is caught (M8, M9, M15 below).
5. **Kill-grace timer.** On the injected clock, cancelled in `finish`. Not suspend-aware: see Low L1.
6. **`performance.now()`.** Right choice. libuv timer time and `performance.now` both come from `uv_hrtime`; the debugger measured both count sleep on this Mac (`debugger-261124-t038-jobs-hang.md:25`). On a platform where they do not count sleep, nothing fires early and nothing is extended. `Date.now()` would be wrong (wall clock jumps for other reasons: NTP, manual change).
7. **Logs, codes-only rule.** No log call in the three files (`rg "log" ` found none). Rule not affected.
8. **File size.** 90 / 107 / 199 lines, all under 200; the test file is at the edge (Low L2, V2).

## Mutation check (scratch copy, 11 tests baseline 11/11)

| # | Mutant | Result |
|---|---|---|
| M1 | beat does not cancel/re-arm wall (and dispose without wall) | caught (5 red) |
| M13 | only `wall.cancel()` removed in beat | caught (2 red) |
| M2 | beat does not re-arm watchdog | caught (4 red, incl. real-Node test) |
| M3 | `wallDeadline += 0` | caught (2 red) |
| M4 | threshold always true | caught (5 red, timeouts) |
| M5 | threshold never true | caught (5 red) |
| M6 | threshold 70 s | caught (4 red) |
| **M7** | **threshold 59 s** | **SURVIVES (11/11)** |
| **M7b** | **threshold 30 s** | **SURVIVES (11/11)** |
| M8 | dispose forgets heartbeat | caught |
| M9 | dispose forgets wall | caught |
| M10 | heartbeat 10 s | caught |
| M11 | `lastBeat` never updated | caught |
| M12 | heartbeat not rescheduled | caught |
| M14 | armWatchdog does not cancel the old one | caught |
| M15 | `killTimer?.cancel()` removed from finish | caught (2 red; first attempt invalid, sed pattern did nothing, redone with python) |

Heartbeat cancel (the caller's first target) and the threshold direction are pinned. The threshold value is not.

## Critical
none

## High
none

## Medium

**M1. The 5 s threshold is not pinned by any test (T5, T1).**
`suspend-aware-timers.ts:11` `export const SUSPEND_GAP_MS = 5_000;` Changing it to 30_000 or 59_000 leaves all 11 tests green (M7, M7b). Every sleep test uses one shape: a single 65 s sleep that makes the 60 s watchdog overdue. There is no sleep between 1 s and 60 s, no test that a gap under the threshold does not extend, and no two sleeps in a row. A 30 s sleep (watchdog not overdue, wall clock possibly overdue) is only covered by the manual `pause-30` run.
Fix: add two tests on `startLimitTimers` or `runProcess` with the fake clock. (a) `ffprobe`-style, wall 10 s: advance 3 s, `sleep(4_000)`, advance 4 s, expect `timeout` (a 4 s gap is below the threshold, no extension). (b) same with `sleep(6_000)`, advance 4 s, expect still running. Optionally a second 65 s sleep.

**M2. A heartbeat that is late by more than 5 s on every beat turns both limits off (premise unverified).**
`suspend-aware-timers.ts:69-75`
```ts
const gap = now - lastBeat;
lastBeat = now;
if (gap > suspendGapMs) { wallDeadline += gap; wall.cancel(); armWall(); armWatchdog(); }
```
When the gap is the whole time since the previous beat, the deadline moves forward as fast as time passes and the watchdog restarts on every beat. Isolated blocks are harmless (bounded by their length, the dev's ruling "never shortened"). Unbounded only if the main-process timer is persistently coalesced or starved to a period above 5 s, for example a heavily swapped machine or a throttled hidden app. I did not measure whether App Nap does this to a 1 s timer in this Electron app. The cost is a job that runs until the user cancels it, not data loss.
Fix options: accept and note it in a comment; or bound the total extension per process (say, a few days, since an overnight sleep is legitimate); or log a code when two beats in a row exceed the threshold. Owner choice, see Question 1.

## Low

**L1. Kill grace is not suspend-aware.** `run-process.ts:62` `killTimer = clock.setTimeout(() => child.kill('SIGKILL'), graceMs);` If the host sleeps right after SIGTERM, the overdue 2 s timer sends SIGKILL at wake, before ffmpeg had awake time to flush. The job ended as cancelled/timeout/stalled and its part file is discarded, so no user-visible effect today. Mention in the comment or ignore.

**L2. Test file is 199 lines (V2).** `run-process-host-sleep.test.ts` breaks the 200-line cap on the next added line, including the tests asked for in M1. Move `FakeClock` (lines 12-50) to `tests/unit/main/jobs/fake-suspend-clock.ts`.

**L3. No timers-released test for the spawn-error path, and `armWatchdog()` after `dispose()` would leak a 60 s timer.** `suspend-aware-timers.ts:62-66` has no `disposed` flag. No path calls `armWatchdog` after `finish` today (`close` comes after stdout ends). Add a `disposed` guard or a test only if a path appears.

**L4. Wall deadline moves by the full gap, which includes 1 s of awake time.** Dev ruling, at most 1 s longer limit per suspend. Fine; the test tolerance (29 s vs 31 s) does not pin it either way.

## Other checklist items

1 Correctness: clean except M2. `>` vs `>=` is irrelevant at a 5 s boundary. 2 Races: clean; `stop()` guarded by `cause || ended`; `finish` can run twice (error then close), `dispose` is idempotent. 3 Error handling: clean; no new catch. 4 Side effects: all timers bounded, cap held. 5 Type safety: clean (scanner, no casts; `heartbeat`/`wall` use definite assignment via ordering, correct because `beat` runs only after both are set). 6 Tests: see M1; negative control: dev red logs (`red1.txt`, `red2.txt`) plus my 15 mutants; the real-Node test (loop blocked with `Atomics.wait`) is not flaky because it relies on expiry order (20 ms heartbeat vs 500 ms watchdog) not on wall time. FakeClock fidelity: it fires by individual expiry across all timers, Node runs per duration list, same outcome here as shown in point 1. 7 Integration: callers `job-runner.ts:112` and `media/probe.ts:25` use `runProcess` unchanged (`clock` optional, default `realClock`); `run-process.test.ts:33` still pins the `4e15` clamp. 8 Observability: no log added; PM declined an `EHOST_SUSPEND` hook. 9 Quality: clear split, comments explain why. 10 Plan: T-041 delivered (code, injectable-clock test, pause-run 65 rc 0 per log). No TODO/FIXME in the three files. 11 Security: scanner clean. 12 Performance: 1 s timer per process, negligible.

review-lessons: T1 (M1), T5 (M1), T2 (satisfied: negative control exists), T4 (the `it.each` list at line 157 has three cases, non-empty), T6 (Low: `it.each` with a `%s` name at line 157; vitest 4.1.x can truncate interpolated case names, I did not check the printed names, a `for` loop over `it(...)` is the team's preferred form), V2 (L2). S, G, C, V1, V3 to V8: not applicable or clean.

## Tech debt
- `suspend-aware-timers.ts`: no `onSuspend` hook, so a sleep is invisible in logs (PM declined, keep declined until support asks).
- `relink-service.ts:107-108` `Date.now()` deadline: T-043.

## Declined to judge
- Electron `powerSaveBlocker` during export: P08 by owner decision.
- Real lid-close or `pmset sleepnow` run: not run by me; `pause-65` freezes node and ffmpeg with SIGSTOP/SIGCONT, which does not change the clock source, it only makes the loop late.
- App Nap behaviour on a hidden window (M2 premise): needs a measurement on a real run.
- Windows/Linux timer semantics during sleep: not assessed (Mac-only scope assumed).

## Positive observations
- Seam first (injectable clock), then behaviour: avoids the false green the dev documented.
- Cancelling overdue timers from inside the earliest-expiring callback is correct and proven on real Node, not only on the fake clock.
- Handle bookkeeping is complete and asserted via `clock.pending() === 0`.

## Recommended actions
1. Add the two threshold tests of M1 (and move `FakeClock` out, L2).
2. Decide on M2 (comment only, or a total-extension cap), see Question 1.
3. Optional: `disposed` guard (L3).

## Questions for the user
1. Should `startLimitTimers` cap the total wall-clock extension per process?
   - Khuyến nghị: not now; add one comment on the "late on every beat" case and keep it as is until a real run shows a coalesced heartbeat. If you want a cap, make it generous (several days) because an overnight sleep is legitimate.
   - Hệ quả nếu chọn sai: without a cap, a persistently starved main process can leave a stuck ffmpeg running until the user cancels; with a too small cap, a job that slept overnight is killed on wake (the bug T-041 fixes).
   - Độ tin cậy: trung bình (the logic is read from `suspend-aware-timers.ts:69-75` and the scenario is not measured).
2. Is the unpinned threshold (M1) acceptable to merge, or do you want the two tests first?
   - Khuyến nghị: add the tests first; they are small and use the existing FakeClock.
   - Hệ quả nếu chọn sai: a later "tuning" of `SUSPEND_GAP_MS` to a large value passes CI and silently stops compensating 6 to 59 s sleeps, which then kill healthy jobs as `stalled`/`timeout`.
   - Độ tin cậy: cao (mutants M7 and M7b stay green, 11/11).
