## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261117-t032-build-scripts.md
- Phase: T-032 build/e2e lock scripts · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: 1 with-out-lock.mjs: done · 2 clean-out.mjs: done · 3 npm scripts: done · 4 tests: done · 5 docs section: done
- Files changed (all within OWNED: yes; no git command run, so no `git status` check; I only touched these paths):
  - scripts/build-tools/with-out-lock.mjs (new, ~150 lines)
  - scripts/build-tools/clean-out.mjs (new, 27 lines)
  - scripts/build-tools/with-out-lock.test.mjs (new, 6 tests)
  - scripts/build-tools/clean-out.test.mjs (new, 4 tests)
  - package.json (scripts block only: +4 entries)
  - docs/DEVELOPMENT_GUIDELINES.md (+1 subsection "Build/e2e commands for agents", under Testing)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run test:scripts` exit 0, 121 tests, 121 pass, 0 fail, 0 skipped (10 are new)
- e2e: `npm run e2e:locked -- tests/e2e/preview` exit 0, `13 passed (31.7s)`; only the preview folder ran, so extra args reach Playwright
- Release gate: `npm run gate:release` exit 0; output includes `cleaned .../OnADate/out`, three `built in` lines, `no test hooks in /Users/nguyenvanmanh/AI-Workspace/src/OnADate/out`. Lock dir absent afterwards (checked).
- Not run: `npm run perf:locked` (same wrapper as e2e:locked, perf suite not asked for); unit/integration suites (no src/ change).
- RED evidence: `node --test scripts/build-tools/*.test.mjs` before any implementation exited 1: `ERR_MODULE_NOT_FOUND: Cannot find module .../clean-out.mjs` and `Cannot find module .../with-out-lock.mjs` (wrapper spawn failed). After implementation: `tests 10, pass 10, fail 0`. Raw output: scratchpad/t032/red.txt, green1.txt.
- Contract: CLI `node scripts/build-tools/with-out-lock.mjs -- <cmd> [args]`; env `BETO_OUT_LOCK_DIR` (default `<tmpdir>/onadate-out.lock`), `BETO_OUT_LOCK_TIMEOUT_MS` (default 1 800 000), `BETO_OUT_LOCK_POLL_MS` (default 500). Exit: child code, 128+n on signal, 3 on lock timeout/error, 64 on missing command, 127 if the command cannot start. `cleanOut({repoRoot, target})` exported; CLI exit 2 on refusal.
- Rulings:
  - Added a 5th script `gate:release:unlocked` (clean → build → check) because `gate:release` must run a multi-step chain under one lock without a shell wrapper · because the wrapper takes an argv, not a shell string · cost if wrong: one extra script name; fold into `gate:release` with `sh -c` if unwanted.
  - Lock dir with no pid file counts as stale only after 10 s · because mkdir and the pid write are two steps and a fresh lock must not be stolen · cost if wrong: a crash in that 1 ms window blocks others for 10 s.
  - Stale takeover is rename-aside then delete, not delete then mkdir · because rename is atomic, so two racers cannot both take over · cost if wrong: none seen.
  - Release only removes the lock if the pid file still holds our pid · because a taken-over lock is someone else's · cost if wrong: a leaked lock until its owner dies.
  - Added two tests beyond the five asked (timeout keeps a live lock; SIGTERM releases) · because the brief requires both behaviours · cost: ~0.5 s of suite time.
- Command-hygiene check: no command I typed contained `rm -rf`, `rm`, or `until mkdir`; test cleanup uses Node `rmSync` inside the test files. `rg -c "rm -rf|until mkdir"` finds only prose: 2 lines in docs/DEVELOPMENT_GUIDELINES.md (the "never" instruction) and 1 comment in clean-out.mjs.
- Needs outside OWNED: none
- Unblocks: any phase or agent running e2e/perf/release gate in parallel (use `e2e:locked`, `perf:locked`, `gate:release`)
- Deferred / known gaps:
  - `test:golden`, `dist` also rebuild `out/` but have no locked variant (not requested).
  - pid reuse after a crash could make a stale lock look live until that pid dies; ignored as unlikely.
  - Lock is per machine (os.tmpdir); two checkouts of the repo on one machine share it by default and serialise needlessly. Set `BETO_OUT_LOCK_DIR` per checkout to split.
  - `docs/DEVELOPMENT_GUIDELINES.md` line 3 says "Status: PARTIAL" with a list of covered topics; I did not edit it (outside "that section only").

## Detail
Behaviour notes: while waiting, the wrapper prints `[out-lock] waiting for <dir>, held by pid N ...` once, then every 30 s. SIGINT/SIGTERM/SIGHUP during the wait exit with 128+n and hold nothing; during the command they are forwarded to the child, and the lock is released in `finally` plus a `process.on('exit')` fallback. SIGKILL of the wrapper leaves the lock; the next runner sees a dead pid and takes over.

Tests (all `test_[system]_[situation]_[expected]`, Arrange/Act/Assert, own temp dir and own lock dir, none touches the real `out/` or the default lock):
- with-out-lock: success holds lock with wrapper pid then releases · non-zero exit forwarded (7) and released · second runner waits (B prints "waiting", does not start until A writes `a-done`) · dead-pid lock taken over · live-pid lock past timeout fails with "timed out", command not run, lock untouched · SIGTERM releases.
- clean-out: default target removes `out/` only · missing `out/` is fine · outside paths refused (`/`, repo root, `src`, `out/main`, `out/../src`, a foreign temp dir) with nothing deleted · CLI with a foreign path exits non-zero.

## Unresolved questions
1. Should `dist` and `test:golden` get locked variants too (they also rebuild `out/`)? Khuyến nghị: yes, add `dist:locked` and `golden:locked` in a follow-up ticket with the same wrapper. Hệ quả nếu chọn sai: an agent running them unlocked can still clobber a parallel e2e build and cause a flaky failure. Độ tin cậy: cao.
2. Should the lock default be per checkout instead of per machine? Khuyến nghị: keep per machine (matches the shared `out/` problem the owner described) and use `BETO_OUT_LOCK_DIR` when two checkouts exist. Hệ quả nếu chọn sai: two unrelated checkouts wait on each other (slow, not wrong). Độ tin cậy: trung bình.
